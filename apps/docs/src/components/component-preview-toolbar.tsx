import { useState } from "react"
import { Input } from "@/components/ui/input"
import { Popover } from "@base-ui/react/popover"
import { cn } from "cn"
import {
  Code2Icon,
  ExternalLinkIcon,
  EyeIcon,
  MonitorIcon,
  MoonIcon,
  MousePointerIcon,
  RotateCcwIcon,
  SlidersHorizontalIcon,
  SmartphoneIcon,
  SunIcon,
  TabletIcon,
} from "lucide-react"

import {
  formatPreviewTelemetry,
  hasActivePopoverOverrides,
  PREVIEW_BREAKPOINT_PRESETS,
  PREVIEW_MIN_WIDTH,
  STUDIO_MAX_WIDTH,
  type PreviewBreakpointPresetId,
  type PreviewDirection,
  type PreviewInputOverride,
  type PreviewStateMessage,
  type PreviewTheme,
} from "../lib/preview-protocol"
import {
  prefetchStylePreference,
  STYLE_NAMES,
  STYLE_PRESETS,
  type StyleName,
} from "../lib/style-preference"

export type PreviewViewMode = "preview" | "code"

export interface ComponentPreviewToolbarProps {
  readonly view: PreviewViewMode
  readonly onViewChange: (view: PreviewViewMode) => void
  readonly activePreset: PreviewBreakpointPresetId | "custom"
  readonly onSelectPreset: (presetId: PreviewBreakpointPresetId) => void
  readonly requestedWidth: number | null
  readonly onExactWidth?: ((width: number) => void) | undefined
  readonly zoomPercent: number
  readonly isScaled: boolean
  readonly telemetry: PreviewStateMessage | null
  readonly previewReady: boolean
  readonly openInNewTabUrl: string
  readonly inputCapabilityControl: "primary" | "override"
  readonly localStyle: StyleName | null
  readonly globalStyle: StyleName
  readonly onLocalStyleChange: (style: StyleName | null) => void
  readonly localTheme: PreviewTheme | null
  readonly globalTheme: PreviewTheme
  readonly onLocalThemeChange: (theme: PreviewTheme | null) => void
  readonly localDir: PreviewDirection
  readonly onLocalDirChange: (dir: PreviewDirection) => void
  readonly localInput: PreviewInputOverride
  readonly onLocalInputChange: (input: PreviewInputOverride) => void
  readonly onReset: () => void
  readonly hasCode?: boolean | undefined
}

function getPresetIcon(id: PreviewBreakpointPresetId) {
  switch (id) {
    case "base":
      return SmartphoneIcon
    case "sm":
    case "md":
      return TabletIcon
    case "auto":
    case "lg":
      return MonitorIcon
  }
}

function ExactWidth({
  width,
  onChange,
}: {
  readonly width: number
  readonly onChange: (width: number) => void
}) {
  const [draft, setDraft] = useState<string | null>(null)
  return (
    <label className="flex items-center gap-1 text-xs">
      <Input
        aria-label="Preview width in pixels"
        type="number"
        inputMode="numeric"
        min={PREVIEW_MIN_WIDTH}
        max={STUDIO_MAX_WIDTH}
        className="w-21 tabular-nums"
        value={draft ?? String(width)}
        onChange={(event) => {
          const input = event.currentTarget
          setDraft(input.value)
          if (input.validity.valid && Number.isInteger(input.valueAsNumber))
            onChange(input.valueAsNumber)
        }}
        onBlur={() => setDraft(null)}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === "Escape") setDraft(null)
        }}
      />
      px
    </label>
  )
}

function deferredMessage(reason: string) {
  switch (reason) {
    case "composition":
      return "Finish composing text to change the Surface."
    case "popup":
      return "Close the nested popup to change the Surface."
    case "gesture":
      return "Release the pointer to change the Surface."
    default:
      return "The Surface will change when the embedded content closes."
  }
}

export function ComponentPreviewToolbar({
  view,
  onViewChange,
  activePreset,
  onSelectPreset,
  requestedWidth,
  onExactWidth,
  zoomPercent,
  isScaled,
  telemetry,
  previewReady,
  openInNewTabUrl,
  inputCapabilityControl,
  localStyle,
  globalStyle,
  onLocalStyleChange,
  localTheme,
  globalTheme,
  onLocalThemeChange,
  localDir,
  onLocalDirChange,
  localInput,
  onLocalInputChange,
  onReset,
  hasCode = true,
}: ComponentPreviewToolbarProps) {
  const hasPopoverOverrides = hasActivePopoverOverrides(
    {
      style: localStyle,
      theme: localTheme,
      dir: localDir,
      inputCapability: localInput,
      resetNonce: 0,
    },
    inputCapabilityControl,
  )

  const studio = onExactWidth !== undefined
  const telemetryText = telemetry
    ? formatPreviewTelemetry(telemetry)
    : previewReady
      ? "ready"
      : "connecting…"

  const widthReadout =
    requestedWidth !== null
      ? `${requestedWidth}px`
      : telemetry
        ? `${telemetry.width}px`
        : "Auto"

  return (
    <div
      data-slot="component-preview-toolbar"
      className="flex flex-col gap-2 border-b border-border bg-muted/40 px-3 py-2 lg:flex-row lg:flex-wrap lg:items-center lg:justify-between"
    >
      {/* Row 1 (Mobile) / Left cluster (Desktop): View toggle + live telemetry + zoom + Open in new tab */}
      <div className="flex flex-wrap items-center justify-between gap-2 lg:justify-start">
        {hasCode && (
          <div
            role="group"
            aria-label="Preview view"
            className="inline-flex items-center gap-0.5 rounded-lg border border-border bg-background p-0.5"
          >
            <button
              type="button"
              aria-pressed={view === "preview"}
              onClick={() => onViewChange("preview")}
              className={cn(
                "inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors outline-none select-none focus-visible:ring-2 focus-visible:ring-ring/60",
                view === "preview"
                  ? "bg-muted text-foreground shadow-2xs"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <EyeIcon aria-hidden="true" className="size-3.5" />
              <span>Preview</span>
            </button>
            <button
              type="button"
              aria-pressed={view === "code"}
              onClick={() => onViewChange("code")}
              className={cn(
                "inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors outline-none select-none focus-visible:ring-2 focus-visible:ring-ring/60 disabled:pointer-events-none disabled:opacity-45",
                view === "code"
                  ? "bg-muted text-foreground shadow-2xs"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Code2Icon aria-hidden="true" className="size-3.5" />
              <span>Code</span>
            </button>
          </div>
        )}

        <div className="flex min-w-0 items-center gap-1.5">
          {studio ? (
            <div
              data-slot="preview-telemetry"
              role="status"
              className="text-sm font-medium tabular-nums"
            >
              {telemetry
                ? `${telemetry.width} px · ${telemetryText}`
                : "connecting…"}
              {telemetry?.openingMode && (
                <p className="text-xs text-foreground/75">
                  {telemetry.openingMode === "staged"
                    ? "Apply required now. Next opening saves immediately."
                    : "Changes save immediately. Next opening requires Apply."}
                </p>
              )}
              {telemetry?.deferred && (
                <p className="text-xs text-foreground/75">
                  {deferredMessage(telemetry.deferred)}
                </p>
              )}
            </div>
          ) : (
            <>
              <span
                data-slot="preview-telemetry"
                aria-live="polite"
                className="inline-flex max-w-full items-center gap-1.5 truncate rounded-md border border-emerald-500/25 bg-emerald-500/10 px-2 py-1 font-mono text-[11px] font-medium text-emerald-700 dark:text-emerald-300"
              >
                <span
                  aria-hidden="true"
                  className="size-1.5 shrink-0 rounded-full bg-emerald-500"
                />
                <span className="truncate">{telemetryText}</span>
              </span>

              <span
                data-slot="preview-width-badge"
                className="hidden items-center rounded-md border border-border bg-background px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground sm:inline-flex"
              >
                {widthReadout}
              </span>
            </>
          )}
          {isScaled && (
            <span
              data-slot="preview-zoom-badge"
              aria-label={`Scaled to ${zoomPercent}%`}
              className="inline-flex items-center rounded-md border border-border bg-background px-1.5 py-0.5 font-mono text-[11px] font-medium text-foreground"
            >
              {zoomPercent}%
            </span>
          )}

          {!studio && (
            <a
              href={openInNewTabUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Open preview in new tab"
              title="Open preview in new tab"
              className="inline-flex size-7 shrink-0 items-center justify-center rounded-md border border-border bg-background text-muted-foreground transition-colors outline-none hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60"
            >
              <ExternalLinkIcon aria-hidden="true" className="size-3.5" />
            </a>
          )}
        </div>
      </div>

      {/* Row 2 (Mobile) / Right cluster (Desktop): Breakpoints + primary Input Capability + Overrides + Reset */}
      <div className="flex flex-wrap items-center justify-between gap-2 lg:justify-end">
        <div
          role="group"
          aria-label="Breakpoint presets"
          className="inline-flex flex-wrap items-center gap-0.5 rounded-lg border border-border bg-background p-0.5"
        >
          {PREVIEW_BREAKPOINT_PRESETS.map((preset) => {
            const Icon = getPresetIcon(preset.id)
            const isActive = activePreset === preset.id
            return (
              <button
                key={preset.id}
                type="button"
                aria-pressed={isActive}
                data-breakpoint-preset={preset.id}
                title={
                  preset.width !== null
                    ? `${preset.label} (${preset.width}px)`
                    : "Auto width"
                }
                onClick={() => onSelectPreset(preset.id)}
                className={cn(
                  "inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs font-medium transition-colors outline-none select-none focus-visible:ring-2 focus-visible:ring-ring/60",
                  isActive
                    ? "bg-muted text-foreground shadow-2xs"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                <Icon
                  aria-hidden="true"
                  className={cn("hidden size-3", !studio && "sm:inline-block")}
                />
                <span>{preset.label}</span>
              </button>
            )
          })}
        </div>

        <div className="flex items-center gap-1.5">
          {onExactWidth && (
            <ExactWidth
              width={requestedWidth ?? telemetry?.width ?? PREVIEW_MIN_WIDTH}
              onChange={onExactWidth}
            />
          )}
          {inputCapabilityControl === "primary" && (
            <div
              role="group"
              aria-label="Input Capability"
              data-slot="primary-input-capability-control"
              className="inline-flex items-center gap-0.5 rounded-lg border border-border bg-background p-0.5"
            >
              {(["auto", "fine", "coarse"] as const).map((mode) => {
                const isActive = localInput === mode
                const label =
                  mode === "auto" ? "Auto" : mode === "fine" ? "Fine" : "Coarse"
                return (
                  <button
                    key={mode}
                    type="button"
                    aria-pressed={isActive}
                    data-input-option={mode}
                    onClick={() => onLocalInputChange(mode)}
                    className={cn(
                      "inline-flex h-7 items-center rounded-md px-2 text-xs font-medium transition-colors outline-none select-none focus-visible:ring-2 focus-visible:ring-ring/60",
                      isActive
                        ? "bg-muted text-foreground shadow-2xs"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {label}
                  </button>
                )
              })}
            </div>
          )}

          <Popover.Root>
            <Popover.Trigger
              aria-label="Preview overrides"
              data-slot="preview-overrides-trigger"
              data-active-override={hasPopoverOverrides ? "true" : "false"}
              className="relative inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-background px-2.5 text-xs font-medium text-foreground transition-colors outline-none select-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/60"
            >
              <SlidersHorizontalIcon aria-hidden="true" className="size-3.5" />
              <span className="hidden sm:inline">Overrides</span>
              {hasPopoverOverrides && (
                <span
                  aria-label="Active overrides"
                  data-slot="override-indicator-dot"
                  className="size-2 rounded-full bg-blue-500"
                />
              )}
            </Popover.Trigger>
            <Popover.Portal>
              <Popover.Positioner sideOffset={8} align="end" className="z-50">
                <Popover.Popup
                  data-slot="preview-overrides-popover"
                  className="w-72 rounded-xl border border-border bg-popover p-3.5 text-popover-foreground shadow-lg outline-none"
                >
                  <div className="flex flex-col gap-3.5">
                    <div>
                      <div className="mb-1.5 flex items-center justify-between text-xs font-medium text-foreground">
                        <span>Style</span>
                        <span className="font-mono text-[11px] text-muted-foreground">
                          {localStyle
                            ? STYLE_PRESETS[localStyle].label
                            : `Global (${STYLE_PRESETS[globalStyle].label})`}
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-1">
                        <button
                          type="button"
                          aria-pressed={localStyle === null}
                          onClick={() => onLocalStyleChange(null)}
                          className={cn(
                            "h-7 rounded-md border px-2 text-xs font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/60",
                            localStyle === null
                              ? "border-primary bg-primary text-primary-foreground"
                              : "border-border bg-background text-muted-foreground hover:text-foreground",
                          )}
                        >
                          Global
                        </button>
                        {STYLE_NAMES.map((styleName) => {
                          const isSelected = localStyle === styleName
                          return (
                            <button
                              key={styleName}
                              type="button"
                              aria-pressed={isSelected}
                              data-override-style={styleName}
                              onPointerEnter={() =>
                                prefetchStylePreference(styleName)
                              }
                              onFocus={() => prefetchStylePreference(styleName)}
                              onClick={() => onLocalStyleChange(styleName)}
                              className={cn(
                                "h-7 rounded-md border px-2 text-xs font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/60",
                                isSelected
                                  ? "border-primary bg-primary text-primary-foreground"
                                  : "border-border bg-background text-muted-foreground hover:text-foreground",
                              )}
                            >
                              {STYLE_PRESETS[styleName].label}
                            </button>
                          )
                        })}
                      </div>
                    </div>

                    <div>
                      <div className="mb-1.5 flex items-center justify-between text-xs font-medium text-foreground">
                        <span>Theme</span>
                        <span className="font-mono text-[11px] text-muted-foreground">
                          {localTheme ?? `Global (${globalTheme})`}
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-1">
                        <button
                          type="button"
                          aria-pressed={localTheme === null}
                          onClick={() => onLocalThemeChange(null)}
                          className={cn(
                            "h-7 rounded-md border px-2 text-xs font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/60",
                            localTheme === null
                              ? "border-primary bg-primary text-primary-foreground"
                              : "border-border bg-background text-muted-foreground hover:text-foreground",
                          )}
                        >
                          Global
                        </button>
                        <button
                          type="button"
                          aria-pressed={localTheme === "light"}
                          data-override-theme="light"
                          onClick={() => onLocalThemeChange("light")}
                          className={cn(
                            "inline-flex h-7 items-center justify-center gap-1 rounded-md border px-2 text-xs font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/60",
                            localTheme === "light"
                              ? "border-primary bg-primary text-primary-foreground"
                              : "border-border bg-background text-muted-foreground hover:text-foreground",
                          )}
                        >
                          <SunIcon aria-hidden="true" className="size-3" />
                          <span>Light</span>
                        </button>
                        <button
                          type="button"
                          aria-pressed={localTheme === "dark"}
                          data-override-theme="dark"
                          onClick={() => onLocalThemeChange("dark")}
                          className={cn(
                            "inline-flex h-7 items-center justify-center gap-1 rounded-md border px-2 text-xs font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/60",
                            localTheme === "dark"
                              ? "border-primary bg-primary text-primary-foreground"
                              : "border-border bg-background text-muted-foreground hover:text-foreground",
                          )}
                        >
                          <MoonIcon aria-hidden="true" className="size-3" />
                          <span>Dark</span>
                        </button>
                      </div>
                    </div>

                    <div>
                      <div className="mb-1.5 flex items-center justify-between text-xs font-medium text-foreground">
                        <span>Direction</span>
                        <span className="font-mono text-[11px] uppercase text-muted-foreground">
                          {localDir}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-1">
                        {(["ltr", "rtl"] as const).map((dirOption) => (
                          <button
                            key={dirOption}
                            type="button"
                            aria-pressed={localDir === dirOption}
                            data-override-dir={dirOption}
                            onClick={() => onLocalDirChange(dirOption)}
                            className={cn(
                              "h-7 rounded-md border px-2 text-xs font-medium uppercase transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/60",
                              localDir === dirOption
                                ? "border-primary bg-primary text-primary-foreground"
                                : "border-border bg-background text-muted-foreground hover:text-foreground",
                            )}
                          >
                            {dirOption}
                          </button>
                        ))}
                      </div>
                    </div>

                    {inputCapabilityControl === "override" && (
                      <div>
                        <div className="mb-1.5 flex items-center justify-between text-xs font-medium text-foreground">
                          <span className="inline-flex items-center gap-1">
                            <MousePointerIcon
                              aria-hidden="true"
                              className="size-3"
                            />
                            <span>Input Capability</span>
                          </span>
                          <span className="font-mono text-[11px] text-muted-foreground">
                            {localInput}
                          </span>
                        </div>
                        <div className="grid grid-cols-3 gap-1">
                          {(["auto", "fine", "coarse"] as const).map((mode) => (
                            <button
                              key={mode}
                              type="button"
                              aria-pressed={localInput === mode}
                              data-override-input={mode}
                              onClick={() => onLocalInputChange(mode)}
                              className={cn(
                                "h-7 rounded-md border px-2 text-xs font-medium capitalize transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/60",
                                localInput === mode
                                  ? "border-primary bg-primary text-primary-foreground"
                                  : "border-border bg-background text-muted-foreground hover:text-foreground",
                              )}
                            >
                              {mode}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </Popover.Popup>
              </Popover.Positioner>
            </Popover.Portal>
          </Popover.Root>

          {(!studio || hasPopoverOverrides) && (
            <button
              type="button"
              onClick={onReset}
              aria-label={studio ? "Clear overrides" : "Reset preview"}
              title={studio ? "Clear overrides" : "Reset preview"}
              data-slot="reset-preview-button"
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-border bg-background px-2 text-xs font-medium text-muted-foreground transition-colors outline-none select-none hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60"
            >
              <RotateCcwIcon aria-hidden="true" className="size-3.5" />
              <span className="sr-only sm:not-sr-only">
                {studio ? "Clear overrides" : "Reset"}
              </span>
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
