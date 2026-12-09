import { cn } from "cn"
import { useTheme } from "fumadocs-ui/provider/base"
import { MonitorIcon, MoonIcon, SunIcon } from "lucide-react"
import { useSyncExternalStore } from "react"

import {
  DEFAULT_THEME,
  handleRovingRadioKeyDown,
  normalizeThemePreference,
  syncActiveQueryParams,
  type ThemePreference,
} from "../lib/style-preference"

const THEME_OPTIONS: ReadonlyArray<{
  readonly value: ThemePreference
  readonly label: string
  readonly Icon: typeof SunIcon
}> = [
  { value: "light", label: "Light", Icon: SunIcon },
  { value: "dark", label: "Dark", Icon: MoonIcon },
  { value: "system", label: "System", Icon: MonitorIcon },
]

const THEME_VALUES: readonly ThemePreference[] = THEME_OPTIONS.map(
  (option) => option.value,
)

const subscribeNoop = () => () => {}
const getClientMounted = () => true
const getServerMounted = () => false

export interface ThemeToggleProps {
  readonly className?: string | undefined
}

export function ThemeToggle({ className }: ThemeToggleProps) {
  const { theme, setTheme } = useTheme()
  const mounted = useSyncExternalStore(
    subscribeNoop,
    getClientMounted,
    getServerMounted,
  )

  const activeTheme: ThemePreference = mounted
    ? (normalizeThemePreference(theme) ?? DEFAULT_THEME)
    : DEFAULT_THEME

  const handleSelect = (nextTheme: ThemePreference) => {
    setTheme(nextTheme)
    syncActiveQueryParams({ theme: nextTheme })
  }

  return (
    <div
      role="radiogroup"
      aria-label="Theme"
      className={cn(
        "inline-flex items-center gap-0.5 rounded-lg border border-border bg-muted/60 p-0.5",
        className,
      )}
    >
      {THEME_OPTIONS.map(({ value, label, Icon }, index) => {
        const isActive = activeTheme === value
        return (
          <button
            key={value}
            type="button"
            role="radio"
            tabIndex={isActive ? 0 : -1}
            aria-checked={isActive}
            aria-label={`${label} theme`}
            title={`${label} theme`}
            data-theme-option={value}
            onClick={() => handleSelect(value)}
            onKeyDown={(event) =>
              handleRovingRadioKeyDown(event, THEME_VALUES, index, handleSelect)
            }
            className={cn(
              "inline-flex size-7 items-center justify-center rounded-md transition-[transform,background-color,color,box-shadow] duration-150 outline-none select-none focus-visible:ring-2 focus-visible:ring-ring/60 active:scale-[0.95] motion-reduce:transition-none motion-reduce:active:transform-none",
              isActive
                ? "bg-background text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <Icon aria-hidden="true" className="size-3.5" />
            <span className="sr-only">{label}</span>
          </button>
        )
      })}
    </div>
  )
}
