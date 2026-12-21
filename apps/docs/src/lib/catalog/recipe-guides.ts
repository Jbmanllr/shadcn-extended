export interface RecipeAssumption {
  readonly label: string
  readonly href: string
  readonly summary: string
}

export interface RecipeStep {
  readonly title: string
  readonly body: string
}

export interface RecipeGuideMeta {
  readonly guideTitle: string
  readonly guideSubtitle: string
  readonly assumes: readonly RecipeAssumption[]
  readonly steps: readonly RecipeStep[]
}

export const RECIPE_GUIDES: Readonly<Record<string, RecipeGuideMeta>> = {
  "edit-profile": {
    guideTitle:
      "Build an adaptive profile form across Drawer, Sheet, and Dialog",
    guideSubtitle:
      "Keep controlled form edits, validation, scroll position, and focus intact as an Overlay Session transitions across Drawer, Sheet, and Dialog.",
    assumes: [
      {
        label: "Overlay Session & Surface Swap",
        href: "/docs/learn/overlay-sessions#surface-swap",
        summary:
          "Preserves open state, focus, and scroll across Breakpoint transitions.",
      },
      {
        label: "Staged Draft",
        href: "/docs/learn/selection-commit#staged-draft",
        summary:
          "Buffers edits above the switching Surfaces until explicit confirmation.",
      },
      {
        label: "Safe area and virtual keyboard",
        href: "/docs/learn/overlay-sessions#safe-area-and-virtual-keyboard",
        summary:
          "Keeps bottom Drawer fields and footer actions visible above the software keyboard.",
      },
    ],
    steps: [
      {
        title: "Lift staged form state above Adaptive",
        body: "Call useStagedValue for the profile draft and bind it to useAdaptiveOverlay with profile.bindOverlay(...) so edits commit on submit and discard on Cancel or Escape.",
      },
      {
        title: "Keep one form element connected to external submit buttons",
        body: "Give the shared <form> a stable useId() value and point each Surface footer's submit button to form={formId} so native constraint validation runs identically on Drawer, Sheet, and Dialog.",
      },
      {
        title: "Mark scroll and focus continuity hooks",
        body: 'Wrap mobile fields in DrawerKeyboardShellBody with data-adaptive-scroll="profile" and tag Save and Cancel with data-adaptive-focus so focus and scroll position restore after a Surface Swap.',
      },
      {
        title: "Mount only the active Surface branch",
        body: "Pass overlay to <Adaptive> with base (Drawer), sm (Sheet), and lg (Dialog) branches so each stock primitive keeps its own header, close button, and footer semantics.",
      },
    ],
  },
  "archive-project": {
    guideTitle:
      "Confirm destructive actions across AlertDrawer and AlertDialog",
    guideSubtitle:
      "Pair AlertDrawer on compact widths with stock AlertDialog on wider Breakpoints while keeping Cancel focused first and backdrop dismissal blocked.",
    assumes: [
      {
        label: "Drag-to-dismiss, detents, and confirmations",
        href: "/docs/learn/overlay-sessions#drag-to-dismiss-detents-and-confirmations",
        summary:
          "Explains non-dismissible confirmation rules across AlertDrawer and AlertDialog.",
      },
      {
        label: "Surface Swap",
        href: "/docs/learn/overlay-sessions#surface-swap",
        summary:
          "Keeps the confirmation prompt open and focused when crossing md.",
      },
      {
        label: "Resolution Cascade",
        href: "/docs/learn/resolution-cascade#resolution-cascade",
        summary:
          "Resolves base to AlertDrawer and md and above to stock AlertDialog.",
      },
    ],
    steps: [
      {
        title: "Share one Overlay Session controller",
        body: "Call useAdaptiveOverlay() above <Adaptive> so opening, closing, and Escape handling remain unified across both confirmation hosts.",
      },
      {
        title: "Pin initial focus to the safe Cancel action",
        body: "Attach a ref to AlertDrawerCancel and AlertDialogCancel and pass initialFocus={cancel} alongside overlay.content so keyboard confirmation never defaults to Archive.",
      },
      {
        title: "Preserve alertdialog semantics on compact widths",
        body: "Render AlertDrawer on base instead of a dismissible Drawer so backdrop taps and downward swipes cannot bypass the confirmation.",
      },
      {
        title: "Reuse action handlers across both Surfaces",
        body: "Share the cancelProps and archiveProps objects—including data-adaptive-focus markers—between AlertDrawerFooter and AlertDialogFooter.",
      },
    ],
  },
  "edit-note": {
    guideTitle: "Edit an anchored note across Drawer and Popover",
    guideSubtitle:
      "Buffer multi-line text inside a Popover on desktop or a keyboard-aware bottom Drawer on phones without mutating hidden form inputs before Apply.",
    assumes: [
      {
        label: "Overlay Session & Surface Swap",
        href: "/docs/learn/overlay-sessions#surface-swap",
        summary:
          "Transfers open state, draft text, and scroll offset between Drawer and Popover.",
      },
      {
        label: "Staged Draft",
        href: "/docs/learn/selection-commit#staged-draft",
        summary:
          "Keeps the committed hidden input untouched until Apply submits.",
      },
      {
        label: "Safe area and virtual keyboard",
        href: "/docs/learn/overlay-sessions#safe-area-and-virtual-keyboard",
        summary: "Lifts the bottom Drawer above the mobile virtual keyboard.",
      },
    ],
    steps: [
      {
        title: "Bind useStagedValue to a Popover-native overlay",
        body: 'Call useAdaptiveOverlay({ nativeSurface: "popover" }) inside value.bindOverlay(...) so the committed note string stays separate from value.draft.',
      },
      {
        title: "Serialize only the committed value",
        body: 'Bind the outer form\'s hidden <input name="note"> and live <output> to value.committed so canceling or dismissing never leaks draft edits.',
      },
      {
        title: "Share the Textarea form across both hosts",
        body: "Link the footer Apply submit button via form={formId} inside DrawerKeyboardShellBody on base and PopoverContent on md.",
      },
    ],
  },
  "choose-date": {
    guideTitle:
      "Adapt a stock Calendar across Drawer and Popover with per-Surface Selection Commit",
    guideSubtitle:
      "Commit calendar clicks immediately when opened in a Popover, or buffer them in a Staged Draft with Apply and Cancel when opened in a Drawer.",
    assumes: [
      {
        label: "Selection Commit",
        href: "/docs/learn/selection-commit#selection-commit",
        summary:
          "Fixes immediate vs staged commit policy when an Overlay Session opens.",
      },
      {
        label: "Staged Draft",
        href: "/docs/learn/selection-commit#staged-draft",
        summary:
          "Holds pending calendar picks across a live Surface Swap until Apply.",
      },
      {
        label: "Segmented input and stock Calendar",
        href: "/docs/learn/date-and-time#segmented-input-and-stock-calendar",
        summary:
          "Shows when stock Calendar is sufficient versus adding segmented date inputs.",
      },
    ],
    steps: [
      {
        title: "Configure per-Surface Selection Commit",
        body: 'Pass commitMode: { drawer: "staged", popover: "immediate" } to useAdaptiveOverlay so the opening Surface decides whether Apply and Cancel stay visible throughout the session.',
      },
      {
        title: "Lift both the selected date and visible month",
        body: "Store the selected date in useStagedValue and the displayed month in useState above the host branch so navigating months survives a Breakpoint change.",
      },
      {
        title: "Preserve day button focus across Surface Swaps",
        body: "Provide FocusableDay with data-adaptive-focus={`day-${isoDate}`} so the focused calendar cell stays focused when switching between Drawer and Popover.",
      },
      {
        title: "Gate footer actions on overlay.commitMode",
        body: 'Render Cancel and Apply whenever overlay.commitMode === "staged"—even after widening from Drawer to Popover mid-session.',
      },
    ],
  },
  "pick-date": {
    guideTitle:
      "Combine a segmented DateField and Calendar across Drawer and Popover",
    guideSubtitle:
      "Synchronize keyboard segment editing and calendar day selection inside one DatePicker with per-Surface Selection Commit.",
    assumes: [
      {
        label: "Temporal value taxonomy",
        href: "/docs/learn/date-and-time#temporal-value-taxonomy",
        summary:
          "Uses CalendarDate values from @internationalized/date without host timezone drift.",
      },
      {
        label: "Segmented input and stock Calendar",
        href: "/docs/learn/date-and-time#segmented-input-and-stock-calendar",
        summary:
          "Pairs keyboard-editable date segments with a visual calendar grid.",
      },
      {
        label: "Selection Commit",
        href: "/docs/learn/selection-commit#selection-commit",
        summary:
          "Switches between staged Drawer commits and immediate Popover commits.",
      },
    ],
    steps: [
      {
        title: "Drive open state and commitMode from useAdaptiveOverlay",
        body: 'Configure nativeSurface: "popover" and commitMode: { drawer: "staged", popover: "immediate" }, then pass overlay.open, overlay.commitMode, and overlay.setOpen to <DatePicker>.',
      },
      {
        title: "Keep DatePicker mounted above switching Surfaces",
        body: "Wrap both the Drawer branch and the Popover branch inside one <DatePicker> root so draft state, validation, and form serialization persist across a Surface Swap.",
      },
      {
        title:
          "Compose DatePickerField and DatePickerCalendar in one shared panel",
        body: 'Place both controls inside <DatePickerPanel> and mount that panel inside DrawerKeyboardShellBody or PopoverContent with matching data-adaptive-scroll="calendar".',
      },
      {
        title: "Return native validation focus to the active trigger",
        body: "Pass validationFocusRef={overlay.triggerRef} so required form validation moves focus to the currently mounted DrawerTrigger or PopoverTrigger.",
      },
    ],
  },
  "plan-stay": {
    guideTitle:
      "Select a check-in and check-out date range across Drawer and Popover",
    guideSubtitle:
      "Keep paired start and end DateRangePickerField segments and calendar bounds synchronized while guarding incomplete ranges from form submission.",
    assumes: [
      {
        label: "Partial Selection",
        href: "/docs/learn/selection-commit#partial-selection",
        summary:
          "Holds single-bound selections outside committed form values until complete.",
      },
      {
        label: "Form values",
        href: "/docs/learn/date-and-time#form-values",
        summary:
          "Serializes startName and endName only when a valid range is committed.",
      },
      {
        label: "Selection Commit",
        href: "/docs/learn/selection-commit#selection-commit",
        summary:
          "Preserves staged Apply/Cancel controls across a live Surface Swap.",
      },
    ],
    steps: [
      {
        title: "Bind startName and endName on one DateRangePicker root",
        body: 'Mount <DateRangePicker> above both Surfaces with startName="checkIn" and endName="checkOut" so incomplete single clicks stay out of FormData.',
      },
      {
        title: 'Pair bound="start" and bound="end" fields with one calendar',
        body: "Render both <DateRangePickerField> inputs and <DateRangePickerCalendar> inside a shared <DateRangePickerPanel>.",
      },
      {
        title:
          "Delegate overlay open and Selection Commit to useAdaptiveOverlay",
        body: "Pass overlay.open, overlay.commitMode, overlay.setOpen, and validationFocusRef={overlay.triggerRef} so staged Drawer sessions keep Apply/Cancel if widened to Popover.",
      },
    ],
  },
  "opening-time": {
    guideTitle:
      "Edit Wall Time with keyboard segments in a staged Drawer or Popover",
    guideSubtitle:
      "Provide a 24-hour segmented TimePickerField inside Drawer or Popover with explicit Apply and Cancel staging on every width.",
    assumes: [
      {
        label: "Wall Time & Hour Cycle",
        href: "/docs/learn/date-and-time#wall-time",
        summary:
          "Stores pure 24-hour clock times independent of date or time zone.",
      },
      {
        label: "Staged Draft",
        href: "/docs/learn/selection-commit#staged-draft",
        summary:
          "Keeps uncommitted segment edits out of the opens field until Apply.",
      },
      {
        label: "Safe area and virtual keyboard",
        href: "/docs/learn/overlay-sessions#safe-area-and-virtual-keyboard",
        summary: "Keeps bottom Drawer controls clear of mobile keyboards.",
      },
    ],
    steps: [
      {
        title: "Keep TimePicker above Adaptive",
        body: 'Mount <TimePicker name="opens" commitMode="staged" hourCycle={24}> outside <Adaptive> so segment edits and committed form values survive a Surface Swap.',
      },
      {
        title: "Wire open state to useAdaptiveOverlay",
        body: "Forward open={overlay.open}, onOpenChange={overlay.setOpen}, and validationFocusRef={overlay.triggerRef} to connect stock Drawer and Popover hosts to TimePicker.",
      },
      {
        title: "Share TimePickerPanel and staged footer actions",
        body: "Render <TimePickerField> inside <TimePickerPanel> and pair <TimePickerCancel> and <TimePickerApply> in DrawerFooter and TimePickerFooter.",
      },
    ],
  },
  "choose-time": {
    guideTitle:
      "Combine a TimeField and half-hour Time Slots across Drawer and Popover",
    guideSubtitle:
      "Let visitors type a Wall Time or select a 30-minute Time Slot with staged mobile commits and immediate desktop commits.",
    assumes: [
      {
        label: "Time View & Time Slot",
        href: "/docs/learn/date-and-time#time-view",
        summary:
          "Combines segmented field editing with a pickable Time Slot grid.",
      },
      {
        label: "Selection Commit",
        href: "/docs/learn/selection-commit#selection-commit",
        summary: "Retains the opening Surface's commit policy across resizes.",
      },
      {
        label: "Wall Time",
        href: "/docs/learn/date-and-time#wall-time",
        summary:
          "Constrains picks between minValue and maxValue using @internationalized/date Time.",
      },
    ],
    steps: [
      {
        title: "Configure bounded Wall Time options",
        body: "Set minValue, maxValue, hourCycle={24}, and minuteStep={30} on <TimePicker> to generate half-hour Time Slots automatically.",
      },
      {
        title: "Bind per-Surface Selection Commit",
        body: 'Use useAdaptiveOverlay({ nativeSurface: "popover", commitMode: { drawer: "staged", popover: "immediate" } }) and forward overlay.commitMode to <TimePicker>.',
      },
      {
        title: "Render TimePickerField and TimePickerSlots together",
        body: "Compose both Time Views inside one <TimePickerPanel> placed inside a scrollable DrawerKeyboardShellBody or PopoverContent container.",
      },
    ],
  },
  "schedule-window": {
    guideTitle: "Choose a start and end Time Range across Drawer and Popover",
    guideSubtitle:
      "Hold an incomplete start-only Time Range as a Partial Selection across Surface Swaps while submitting only complete start and end bounds.",
    assumes: [
      {
        label: "Time Range",
        href: "/docs/learn/date-and-time#time-range",
        summary:
          "Emits an ordered start-to-end Wall Time pair only when complete.",
      },
      {
        label: "Partial Selection",
        href: "/docs/learn/selection-commit#partial-selection",
        summary:
          "Keeps a single selected bound visible across resizes without submitting it.",
      },
      {
        label: "Selection Commit",
        href: "/docs/learn/selection-commit#selection-commit",
        summary:
          "Stages Drawer edits behind Apply/Cancel and commits Popover ranges immediately.",
      },
    ],
    steps: [
      {
        title: "Mount TimeRangePicker above switching hosts",
        body: 'Keep <TimeRangePicker startName="start" endName="end"> outside the Drawer/Popover conditional so a Partial Selection stays live across a Surface Swap.',
      },
      {
        title: "Wire separate start and end Time Slot grids",
        body: 'Render <TimeRangePickerSlots bound="start" /> and <TimeRangePickerSlots bound="end" /> inside one <TimeRangePickerPanel>.',
      },
      {
        title: "Keep staged actions synchronized with overlay.commitMode",
        body: "Show TimeRangePickerCancel and TimeRangePickerApply in DrawerFooter when staged, and inside TimeRangePickerFooter in Popover.",
      },
    ],
  },
  "schedule-meeting": {
    guideTitle: "Pick a calendar date and UTC time slot in one DateTimePicker",
    guideSubtitle:
      "Combine Calendar, TimeField, and Time Slots in one DateTimePicker that keeps a date-only Partial Selection out of form submission until a time is chosen.",
    assumes: [
      {
        label: "Temporal value taxonomy",
        href: "/docs/learn/date-and-time#temporal-value-taxonomy",
        summary: "Pairs CalendarDate and Wall Time into a zoned ZonedDateTime.",
      },
      {
        label: "DST Disambiguation & Form values",
        href: "/docs/learn/date-and-time#dst-disambiguation",
        summary:
          "Resolves explicit IANA time zones cleanly before serializing FormData.",
      },
      {
        label: "Partial Selection",
        href: "/docs/learn/selection-commit#partial-selection",
        summary:
          "Preserves a chosen date across resizes without submitting an incomplete timestamp.",
      },
    ],
    steps: [
      {
        title: "Set an explicit timeZone and Wall Time bounds",
        body: 'Configure <DateTimePicker name="at" timeZone="UTC" minTime={new Time(9)} maxTime={new Time(11)} minuteStep={30}> above both overlay hosts.',
      },
      {
        title: "Compose Calendar, TimeField, and TimeSlots in one panel",
        body: "Render DateTimePickerCalendar, DateTimePickerTimeField, and DateTimePickerTimeSlots inside <DateTimePickerPanel> so both Surfaces share one UI tree.",
      },
      {
        title: "Connect overlay lifecycle and validation focus",
        body: "Forward overlay.open, overlay.commitMode, overlay.setOpen, and validationFocusRef={overlay.triggerRef} so staged Drawer sessions survive widening to Popover.",
      },
    ],
  },
  "move-document": {
    guideTitle:
      "Adapt a Dropdown Menu with nested submenus into a Drilldown Drawer",
    guideSubtitle:
      "Author one polymorphic MenuList tree with checkboxes, shortcuts, and nested submenus that renders in DropdownMenu on desktop and a Drilldown Drawer on mobile.",
    assumes: [
      {
        label: "Menu List",
        href: "/docs/learn/menus-and-navigation#menu-list",
        summary:
          "Maps one command tree across native menus and touch-friendly Drawer rows.",
      },
      {
        label: "Drilldown",
        href: "/docs/learn/menus-and-navigation#drilldown",
        summary:
          "Pushes nested submenus onto a view stack with Back navigation and Escape support.",
      },
      {
        label: "Surface Swap",
        href: "/docs/learn/overlay-sessions#surface-swap",
        summary:
          "Restores active menu item focus and submenu depth when crossing md.",
      },
    ],
    steps: [
      {
        title: "Author commands once with MenuList primitives",
        body: "Declare MenuCheckboxItem, MenuSub / MenuSubTrigger / MenuSubContent, MenuShortcut, and MenuItem in a single JSX tree.",
      },
      {
        title: "Bridge the command tree with useMenuListSession",
        body: "Pass overlay and commands to useMenuListSession(overlay, commands) to get synchronized props for both Drawer (<MenuList {...menu.list} />) and DropdownMenu ({menu.nativeItems}).",
      },
      {
        title: "Guard destructive commands without losing focus",
        body: "Call event.preventDefault() inside the Remove handler when pinned is true and announce the refusal with a live region while keeping the menu open.",
      },
      {
        title: "Handle container keyboard shortcuts once",
        body: "Listen for Alt+P on the enclosing <section> so keyboard toggling works both when the menu is closed and when it is open on either Surface.",
      },
    ],
  },
  "label-card": {
    guideTitle: "Pair a right-click Context Menu with a touch Drawer trigger",
    guideSubtitle:
      "Keep stock ContextMenuTrigger mounted across widths while swapping the popup between ContextMenuContent on md+ and a touch-reachable Drawer with MenuList on base.",
    assumes: [
      {
        label: "Menu List",
        href: "/docs/learn/menus-and-navigation#menu-list",
        summary: "Renders one command tree across ContextMenu and Drawer.",
      },
      {
        label: "Match the trigger to the task",
        href: "/docs/learn/choosing-a-surface#match-the-trigger-to-the-task",
        summary:
          "Explains why touch users need a visible trigger alongside a right-click target.",
      },
      {
        label: "Surface Swap",
        href: "/docs/learn/overlay-sessions#surface-swap",
        summary: "Keeps an open submenu active when the viewport crosses md.",
      },
    ],
    steps: [
      {
        title: "Keep ContextMenu and its card trigger permanently mounted",
        body: "Pass {...overlay.getNativeRootProps()} to <ContextMenu> outside <Adaptive> so right-click and long-press state never unmount during a Surface Swap.",
      },
      {
        title:
          "Gate only ContextMenuContent and the mobile Drawer with Adaptive",
        body: 'Render ContextMenuContent on md (base={null}) and a separate <Drawer> with an explicit "Card actions" DrawerTrigger on base (md={null}).',
      },
      {
        title: "Share command state via useMenuListSession",
        body: "Feed one MenuList command tree into useMenuListSession(overlay, commands) so submenu navigation and Alt+L lock state stay synchronized on both Surfaces.",
      },
    ],
  },
  "organize-table": {
    guideTitle:
      "Keep Menubar triggers mounted while adapting submenus to a Drawer",
    guideSubtitle:
      "Track activeTriggerId across multiple Menubar menus so Table and View open natively on md+ and route the active menu's commands into a Drawer on base.",
    assumes: [
      {
        label: "Menu List",
        href: "/docs/learn/menus-and-navigation#menu-list",
        summary:
          "Adapts multi-level Menubar items and submenus into Drawer Drilldown rows.",
      },
      {
        label: "Overlay Session & Surface Swap",
        href: "/docs/learn/overlay-sessions#surface-swap",
        summary:
          "Preserves which Menubar trigger is open and its submenu depth across resizes.",
      },
      {
        label: "Drilldown",
        href: "/docs/learn/menus-and-navigation#drilldown",
        summary:
          "Lets Escape step back one submenu level before dismissing the Drawer.",
      },
    ],
    steps: [
      {
        title: "Assign stable trigger IDs to each MenubarMenu",
        body: 'Spread overlay.getNativeRootProps("table") and overlay.getNativeRootProps("view") onto each <MenubarMenu> so useAdaptiveOverlay tracks overlay.activeTriggerId.',
      },
      {
        title: "Select the active command tree from overlay.activeTriggerId",
        body: "Pass view ? showGrid : table into useMenuListSession(overlay, ...) so the mobile Drawer displays whichever menu the visitor opened.",
      },
      {
        title: "Keep Menubar triggers in place on every width",
        body: "Gate each <MenubarContent> to md={...} (base={null}) and mount the shared <Drawer> on base={...} (md={null}) so tapping either trigger opens the active Surface.",
      },
    ],
  },
  "set-priority": {
    guideTitle:
      "Keep a stock Select trigger while adapting choices into a RadioGroup Drawer",
    guideSubtitle:
      "Render stock SelectContent on md+ and a RadioGroup inside a bottom Drawer on base while keeping one SelectTrigger mounted and committing immediately.",
    assumes: [
      {
        label: "Selection Commit",
        href: "/docs/learn/selection-commit#selection-commit",
        summary:
          "Uses immediate commit on every width so selecting a radio option closes the Drawer.",
      },
      {
        label: "Surface Swap",
        href: "/docs/learn/overlay-sessions#surface-swap",
        summary:
          "Transfers focus between SelectItem and RadioGroupItem using data-adaptive-focus.",
      },
      {
        label: "Native Surface & Drawer",
        href: "/docs/learn/choosing-a-surface#native-surface",
        summary: "Keeps the stock Select control untouched on desktop.",
      },
    ],
    steps: [
      {
        title: "Keep stock Select and SelectTrigger mounted across Breakpoints",
        body: "Spread overlay.getNativeRootProps() onto <Select> outside <Adaptive> so the trigger button, label association, and native form input stay mounted through a Surface Swap.",
      },
      {
        title: "Swap only the popup list at md",
        body: "Render <SelectContent> in an <Adaptive base={null} md={...} /> child and a <Drawer> containing <RadioGroup> in a sibling <Adaptive base={...} md={null} />.",
      },
      {
        title: "Tag matching options with data-adaptive-focus",
        body: "Apply data-adaptive-focus={option} on both SelectItem and RadioGroupItem so keyboard focus follows the highlighted priority across resizes.",
      },
    ],
  },
  "find-city": {
    guideTitle:
      "Adapt a searchable Combobox into a Drawer with an inline filtered list",
    guideSubtitle:
      "Keep search text separate from the committed city, preserve active option highlight across Surface Swaps, and stage mobile picks behind Apply and Cancel.",
    assumes: [
      {
        label: "Selection Commit & Staged Draft",
        href: "/docs/learn/selection-commit#staged-draft",
        summary:
          "Separates search text and staged picks from the committed form value.",
      },
      {
        label: "Overlay Session & Surface Swap",
        href: "/docs/learn/overlay-sessions#surface-swap",
        summary:
          "Keeps the search input focused and the list open when crossing md.",
      },
      {
        label: "Safe area and virtual keyboard",
        href: "/docs/learn/overlay-sessions#safe-area-and-virtual-keyboard",
        summary:
          "Uses DrawerKeyboardShell so the search box and list stay visible above the keyboard.",
      },
    ],
    steps: [
      {
        title: "Separate search query state from staged selection",
        body: "Store the typed filter query in useState and the chosen city in useStagedValue, clearing the query in onOpenChangeComplete once the session closes.",
      },
      {
        title: "Cancel item-press close when staged",
        body: 'Inside onOpenChange, call details.cancel() when !next && details.reason === "item-press" && overlay.commitMode === "staged" so tapping a city updates the draft instead of closing.',
      },
      {
        title: "Switch between inline Drawer Combobox and popup Combobox",
        body: "Mount <Combobox inline open {...control}> inside DrawerKeyboardShell on base and <Combobox {...overlay.root} {...control} modal={false}> on md.",
      },
      {
        title: "Restore active option highlight across swaps",
        body: "Capture the [data-highlighted] city in a callback ref cleanup and re-highlight the matching option in the incoming list after mount.",
      },
    ],
  },
  "browse-ancestors": {
    guideTitle:
      "Collapse overflowing Breadcrumb ancestors into a dropdown or Drawer",
    guideSubtitle:
      "Measure container width with BreadcrumbOverflowList to keep the current page visible and move hidden ancestors into a dropdown on md+ or a NavList Drawer on base.",
    assumes: [
      {
        label: "Breadcrumb Overflow",
        href: "/docs/learn/menus-and-navigation#breadcrumb-overflow",
        summary:
          "Moves intermediate ancestors by measured width while keeping path order intact.",
      },
      {
        label: "Nav List",
        href: "/docs/learn/menus-and-navigation#nav-list",
        summary:
          "Renders overflowed ancestor links inside a touch-friendly Drawer list.",
      },
      {
        label: "Surface Swap",
        href: "/docs/learn/overlay-sessions#surface-swap",
        summary: "Keeps the focused ancestor link active when crossing md.",
      },
    ],
    steps: [
      {
        title: "Separate overflow measurement from Surface choice",
        body: 'Let <BreadcrumbOverflowList> measure available container width while useAdaptiveOverlay({ nativeSurface: "dropdown", responsive }) chooses dropdown vs Drawer by Breakpoint.',
      },
      {
        title: "Swap only the overflow render prop",
        body: 'Return the provided dropdown when overlay.surface !== "drawer", or wrap trigger and items in stock <Drawer> + <NavList> when overlay.surface === "drawer".',
      },
      {
        title: "Preserve current page visibility and Escape focus return",
        body: "Keep the trailing <BreadcrumbPage> outside the overflow panel and wire trigger via <DrawerTrigger render={trigger} /> so Escape returns focus to the ellipsis button.",
      },
    ],
  },
  "browse-overflow": {
    guideTitle:
      "Move overflowing Navigation Menu entries into a dropdown or Drawer",
    guideSubtitle:
      "Keep leading links in a stock NavigationMenu and route width-overflowed links and nested sections into a dropdown on md+ or a NavList Drawer on base.",
    assumes: [
      {
        label: "Navigation Overflow",
        href: "/docs/learn/menus-and-navigation#navigation-overflow",
        summary:
          "Measures available width to move trailing entries in order without duplicating links.",
      },
      {
        label: "Nav List",
        href: "/docs/learn/menus-and-navigation#nav-list",
        summary:
          "Renders overflowed nested NavSections as accordion, Drilldown, or nested Drawers.",
      },
      {
        label: "Surface Swap",
        href: "/docs/learn/overlay-sessions#surface-swap",
        summary:
          "Preserves open section state and focused links when crossing md.",
      },
    ],
    steps: [
      {
        title:
          "Connect useAdaptiveOverlay, useNavigationMenuOverflow, and useNavListOverflow",
        body: "Create overlay first, pass { overlay } into useNavigationMenuOverflow, and bridge navigation.drawer with useNavListOverflow(overlay, navigation.drawer, mode).",
      },
      {
        title: "Author NavLink and NavSection entries once",
        body: "Place all top-level links and nested <NavSection> trees inside <NavigationMenuOverflowList> so visible items and overflowed items share one active-route source.",
      },
      {
        title: "Render the overflow panel from the active Surface",
        body: "Inside the overflow callback, render stock <Drawer> + <NavList {...drawer.list}> on base and return the native dropdown on md+.",
      },
    ],
  },
  "browse-site": {
    guideTitle:
      "Share one navigation tree across NavigationMenu and mobile Drawer layouts",
    guideSubtitle:
      "Render nested NavSection and NavLink entries inside stock NavigationMenu on md+ and switch between Accordion, Drilldown, and Nested Drawers on base.",
    assumes: [
      {
        label: "Nav List",
        href: "/docs/learn/menus-and-navigation#nav-list",
        summary:
          "Adapts one hierarchical link tree across desktop NavigationMenu and Drawer layouts.",
      },
      {
        label: "Drilldown",
        href: "/docs/learn/menus-and-navigation#drilldown",
        summary:
          "Supports multi-level nested sections with Back navigation and focus return.",
      },
      {
        label: "Surface Swap",
        href: "/docs/learn/overlay-sessions#surface-swap",
        summary:
          "Keeps the active nested link focused when resizing between Drawer and NavigationMenu.",
      },
    ],
    steps: [
      {
        title: "Declare the link hierarchy once with NavSection and NavLink",
        body: "Build one JSX fragment of nested <NavSection> and <NavLink> items driven by the current route so desktop and mobile never drift.",
      },
      {
        title: "Bridge both hosts with useNavListSession",
        body: "Pass overlay, items, and { entry, mode } to useNavListSession to produce Drawer props (nav.root, nav.triggers, nav.content, nav.list) and native NavigationMenu props (nav.native, nav.nativeItems).",
      },
      {
        title: "Support single-menu and per-section mobile entries",
        body: 'Render nav.triggers ?? <DrawerTrigger ... /> inside the base <Drawer> so switching entry between "menu" and "sections" updates mobile triggers without remounting the link tree.',
      },
    ],
  },
}
