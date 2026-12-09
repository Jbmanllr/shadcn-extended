import { format } from "date-fns"
import { XIcon } from "lucide-react"
import { useId, useState } from "react"

import { Calendar } from "@/components/ui/calendar"
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxTrigger,
} from "@/components/ui/combobox"
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { InputGroupAddon, InputGroupButton } from "@/components/ui/input-group"
import {
  NativeSelect,
  NativeSelectOptGroup,
  NativeSelectOption,
} from "@/components/ui/native-select"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

import {
  ExtendedDemoCanvas,
  FamilySection,
  FamilyShowcaseCard,
} from "../family-section"
import { getFamilySummary } from "../unified-catalog"

const FULL_WIDTH_EXTENDED_PICKERS = new Set<string>([
  "date-time-picker",
  "faceted-filter",
  "systheme-command",
  "systheme-date-time-picker",
  "systheme-filters",
  "systheme-time-picker",
  "systheme-time-range-picker",
  "time-picker",
  "time-range-picker",
])

const INITIAL_CALENDAR_DATE = new Date(2026, 4, 14)

const FRAMEWORK_OPTIONS = [
  "React Router",
  "Next.js",
  "Vite",
  "Astro",
  "TanStack Start",
  "Remix",
] as const

const AMERICAS_TIMEZONES = [
  { value: "America/New_York", label: "Eastern Time (New York)" },
  { value: "America/Chicago", label: "Central Time (Chicago)" },
  { value: "America/Los_Angeles", label: "Pacific Time (Los Angeles)" },
] as const

const EUROPE_TIMEZONES = [
  { value: "Europe/London", label: "GMT (London)" },
  { value: "Europe/Paris", label: "CET (Paris)" },
  { value: "Europe/Berlin", label: "CET (Berlin)" },
] as const

const TIMEZONE_LABELS: Readonly<Record<string, string>> = Object.fromEntries(
  [...AMERICAS_TIMEZONES, ...EUROPE_TIMEZONES].map((item) => [
    item.value,
    item.label,
  ]),
)

const CALENDAR_DAY_LABEL_FORMATTER = new Intl.DateTimeFormat("en-US", {
  weekday: "long",
  month: "long",
  day: "numeric",
  year: "numeric",
})

function formatCalendarDayLabel(
  date: Date,
  modifiers: { readonly today?: boolean; readonly selected?: boolean },
): string {
  const base = CALENDAR_DAY_LABEL_FORMATTER.format(date)
  if (modifiers.today && modifiers.selected) {
    return `Today, ${base}, selected`
  }
  if (modifiers.today) {
    return `Today, ${base}`
  }
  if (modifiers.selected) {
    return `${base}, selected`
  }
  return base
}

function CalendarShowcase() {
  const [selectedDate, setSelectedDate] = useState<Date | undefined>(
    INITIAL_CALENDAR_DATE,
  )

  return (
    <div className="flex flex-col items-center gap-3">
      <Calendar
        mode="single"
        selected={selectedDate}
        onSelect={setSelectedDate}
        defaultMonth={INITIAL_CALENDAR_DATE}
        labels={{
          labelNav: () => "Stock calendar month navigation",
          labelDayButton: formatCalendarDayLabel,
        }}
        className="rounded-lg border border-border"
      />
      <p className="text-xs text-muted-foreground">
        {selectedDate
          ? `Selected: ${format(selectedDate, "PPP")}`
          : "Select a date on the calendar."}
      </p>
    </div>
  )
}

function ComboboxShowcase() {
  const comboboxId = useId()
  const [framework, setFramework] = useState<string | null>("React Router")

  return (
    <FieldGroup className="w-full max-w-xs">
      <Field>
        <FieldLabel htmlFor={comboboxId}>Target framework</FieldLabel>
        <Combobox
          items={FRAMEWORK_OPTIONS}
          value={framework}
          onValueChange={(next) => {
            setFramework(typeof next === "string" ? next : null)
          }}
        >
          <ComboboxInput
            id={comboboxId}
            placeholder="Search frameworks…"
            showTrigger={false}
            showClear={false}
            className="w-full"
          >
            <InputGroupAddon align="inline-end">
              {framework ? (
                <InputGroupButton
                  size="icon-xs"
                  variant="ghost"
                  aria-label="Clear selected framework"
                  onClick={() => setFramework(null)}
                >
                  <XIcon aria-hidden="true" />
                </InputGroupButton>
              ) : null}
              <InputGroupButton
                size="icon-xs"
                variant="ghost"
                render={
                  <ComboboxTrigger aria-label="Toggle framework options" />
                }
              />
            </InputGroupAddon>
          </ComboboxInput>
          <ComboboxContent>
            <ComboboxEmpty>No framework found.</ComboboxEmpty>
            <ComboboxList>
              {(item: string) => (
                <ComboboxItem key={item} value={item}>
                  {item}
                </ComboboxItem>
              )}
            </ComboboxList>
          </ComboboxContent>
        </Combobox>
        <FieldDescription>
          {framework
            ? `Selected: ${framework}`
            : "Type to filter available frameworks."}
        </FieldDescription>
      </Field>
    </FieldGroup>
  )
}

function NativeSelectShowcase() {
  const regionId = useId()
  const [region, setRegion] = useState("us-east-1")

  return (
    <FieldGroup className="w-full max-w-xs">
      <Field>
        <FieldLabel htmlFor={regionId}>Deployment region</FieldLabel>
        <NativeSelect
          id={regionId}
          value={region}
          onChange={(event) => setRegion(event.target.value)}
          className="w-full"
        >
          <NativeSelectOptGroup label="North America">
            <NativeSelectOption value="us-east-1">
              US East (N. Virginia)
            </NativeSelectOption>
            <NativeSelectOption value="us-west-2">
              US West (Oregon)
            </NativeSelectOption>
          </NativeSelectOptGroup>
          <NativeSelectOptGroup label="Europe">
            <NativeSelectOption value="eu-west-1">
              Europe (Ireland)
            </NativeSelectOption>
            <NativeSelectOption value="eu-central-1">
              Europe (Frankfurt)
            </NativeSelectOption>
          </NativeSelectOptGroup>
        </NativeSelect>
        <FieldDescription>{`Active region: ${region}`}</FieldDescription>
      </Field>
    </FieldGroup>
  )
}

function SelectShowcase() {
  const timezoneId = useId()
  const [timezone, setTimezone] = useState("America/New_York")

  return (
    <FieldGroup className="w-full max-w-xs">
      <Field>
        <FieldLabel htmlFor={timezoneId}>Default timezone</FieldLabel>
        <Select
          items={TIMEZONE_LABELS}
          value={timezone}
          onValueChange={(next) => {
            if (typeof next === "string") {
              setTimezone(next)
            }
          }}
        >
          <SelectTrigger id={timezoneId} className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              <SelectLabel>Americas</SelectLabel>
              {AMERICAS_TIMEZONES.map((zone) => (
                <SelectItem key={zone.value} value={zone.value}>
                  {zone.label}
                </SelectItem>
              ))}
            </SelectGroup>
            <SelectSeparator />
            <SelectGroup>
              <SelectLabel>Europe</SelectLabel>
              {EUROPE_TIMEZONES.map((zone) => (
                <SelectItem key={zone.value} value={zone.value}>
                  {zone.label}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
        <FieldDescription>{`Selected zone: ${timezone}`}</FieldDescription>
      </Field>
    </FieldGroup>
  )
}

export default function PickersFamilyPage() {
  const summary = getFamilySummary("pickers")

  return (
    <div className="flex min-w-0 flex-col gap-8">
      <FamilySection
        id="extended"
        title="Extended Components"
        count={summary.extendedCount}
        description="Adaptive Systheme Base UI pickers, commands, and filter hubs adapting across Popover, Drawer, and Sheet."
      >
        {summary.extended.map((item) => {
          const isFullWidth = FULL_WIDTH_EXTENDED_PICKERS.has(item.name)
          return (
            <FamilyShowcaseCard
              key={item.name}
              slug={item.name}
              fullWidth={isFullWidth}
              canvasClassName={isFullWidth ? "items-stretch" : undefined}
            >
              <ExtendedDemoCanvas
                name={item.name}
                demoProps={
                  item.name === "systheme-command-dialog"
                    ? { shortcut: false }
                    : undefined
                }
              />
            </FamilyShowcaseCard>
          )
        })}
      </FamilySection>

      <FamilySection
        id="stock"
        title="Stock shadcn/ui Components"
        count={4}
        description="Official @shadcn Base UI calendar, select, combobox, and native select primitives synced across all 5 visual styles."
      >
        <FamilyShowcaseCard slug="calendar">
          <CalendarShowcase />
        </FamilyShowcaseCard>

        <FamilyShowcaseCard slug="combobox">
          <ComboboxShowcase />
        </FamilyShowcaseCard>

        <FamilyShowcaseCard slug="native-select">
          <NativeSelectShowcase />
        </FamilyShowcaseCard>

        <FamilyShowcaseCard slug="select">
          <SelectShowcase />
        </FamilyShowcaseCard>
      </FamilySection>
    </div>
  )
}
