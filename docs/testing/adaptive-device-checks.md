# Check adaptive interactions on real devices

Use this checklist to verify what people can reach, hear and submit during a [Surface Swap](../../GLOSSARY.md). Record each run on the pull request. **All cases start unverified.** WebKit automation, simulated keyboards and axe results belong in separate evidence.

## Prepare a run

Use the candidate preview and a clean shadcn Base UI app with the same revision of the copied example. Record the URL or fixture, commit, date, device, operating system, browser, assistive technology versions and input method. Use test data and a disposable file.

- On a physical iPhone, use Safari with rotation unlocked and its toolbars visible. Test touch with VoiceOver off first. Then enable VoiceOver, swipe forward and backward through each interface, and double-tap once to activate a control.
- On Windows, repeat the overlay and navigation checks with a keyboard alone, then with NVDA. Use Tab and Shift+Tab for focus, browse in both directions and record what NVDA announces. Use a hardware keyboard for Escape on iPhone.
- Record the actual viewport before and after each change. Rotation counts as a swap only if the Surface changes. For exact widths, resize the desktop window or Studio preview. Keep focus in the example when testing selection.

For each case, record **pass**, **fail** or **unverified**, the actual focus target, announcements, visible or submitted value and a trace or recording. If a fixture or device is unavailable, name it and the first step left to run. Record preview and copy results separately.

## Check the modal boundary and focus return

Run these [regression checks](https://github.com/Jbmanllr/shadcn-extended/issues/382) with VoiceOver and repeat with NVDA and keyboard alone.

1. Open a non-modal Dialog at 1,440 px. Check that you can reach a background link. Narrow to a modal Drawer at 390 px. Listen for its title and description. Traverse past both ends and try the same link. Only the Drawer should be operable. Close it once. Focus should return to the visible trigger and the link should work again.
2. In Studio at `/playgrounds/adaptive`, open **File** in the Menu List to Menubar example at 1,150 px. Narrow to 390 px and press Escape once. Wait for the exit. **File** should have focus and stay closed until you deliberately reopen it with Enter.
3. For [H16](https://github.com/Jbmanllr/shadcn-extended/issues/388), open a staged Select in a Drawer at 390 px. Traverse both ends of the choices and footer. Select **Astro** and check its announced role and checked state. Apply once and reopen to verify the choice. Repeat in the copied example and an unmodified stock Drawer with the same controls. Record any unnamed button, duplicate stop or focus escape in each. Keep the WebKit `aria-command-name` warning separate from what VoiceOver announces.
4. Open **Document actions** at `/preview/menu-list-demo` in landscape at 667 × 375 px. Scroll to **Delete**, activate it and check the demo’s last action. Repeat at 200% zoom in **Drilldown** and **Nested drawer**. Open **Share** → **Export** and dismiss one level. The parent should stay operable with focus on **Export**.

## Check the Safari keyboard, gestures and pickers

Open `/playgrounds/time-pickers`. Leave **VirtualKeyboardProvider Simulator** at **OSK Closed (0px)** to use the real keyboard. Under **Adaptive Drawer Composition**, set **Surface preview** to **DrawerKeyboardShell** and **Drawer Edge Direction** to **Bottom**. Repeat in light and dark themes. Measure targets in CSS pixels with Safari Web Inspector.

### Time and range checks for [#179](https://github.com/Jbmanllr/shadcn-extended/issues/179)

1. Tap the keyboard probe, then the **Composed Time Picker** input. Check that both use at least 16 px text and Safari keeps the zoom level. The field and footer should clear the keyboard. Close and reopen with **24h** for a numeric keyboard and **12h** for text.
2. In **Columns**, drag vertically on the hour column at its upper limit and on AM/PM. The Drawer should stay open. Drag its handle down to close. Repeat on **Right**, dismissing horizontally. Set **Columns scroll snap** to **y proximity**. Tap another hour and check that the choice sticks on release.
3. In **24h**, type 10:00 and tap **Apply** without first leaving the field. Reopen to confirm 10:00. Repeat with a different value for each action. **Cancel** should restore 10:00. **Clear** should empty the draft. **Reset** should restore 09:30. Both draft actions should keep the Drawer open without a validation error. Repeat on the range end field with a valid end time. The range resets to 09:00–10:30.
4. In **Composed Time Range Picker**, drag the presets sideways, choose 22:00–02:00 and apply. The rail should scroll without dismissal. Check the **+1d** preset and summary in both themes. Measure 44 × 44 px minimum targets for presets, columns, list and footer, and at least 44 px height for both bound tabs.

### Date and time checks for [#187](https://github.com/Jbmanllr/shadcn-extended/issues/187)

1. In **Composed DateTime Picker (DST)**, scroll from the calendar to the time controls in portrait and landscape. One body should scroll. Check 44 × 44 px days and a legible footer above the home indicator with actions at least 44 px tall.
2. Close before changing **DateTime DST scenario**. Reopen for **Fall-back (NY 01:30)** and **Lord Howe (+30m)**. Toggle **Earlier** and **Later**. Each target should measure at least 44 × 44 px. Check that the selected occurrence changes without opening the keyboard. Reopen for **Spring-forward (NY Mar 8)** and check that the 02:30 gap resolves to 03:30.
3. Edit the time. Tap **Swap to Popover**, then **Swap to Drawer**. The draft should remain visible. Cancel and reopen to check the original value. Repeat with Apply and check the new value.

## Test the experimental portal and native input

Keep the [same-document portal](https://github.com/Jbmanllr/shadcn-extended/issues/410) **experimental** until real composition, rotation, touch, zoom, VoiceOver, NVDA and keyboard checks pass. Use the candidate’s client-side form with an uncontrolled field, file input, local counter and child popup. Compare a single CSS-positioned host and a form with shared state. Only the portal and single host need to preserve the same field nodes.

1. Open at 1,100 px. Type `abcdef` in the second field, choose a file and increment the counter twice. Scroll the form and select `bcd` backward. Narrow to 390 px and widen again. Repeat by rotating the phone at normal and 200% zoom. On a hybrid device, repeat with a verified fine → coarse → fine primary pointer change. Check focus, selection direction where supported and scroll position within the new bounds.
2. Check that the file, text, count of two and form layout survive. Listen for the correct title and description and traverse the modal boundary again. Submit once. Expect one submission with the file and text. Reopen and check for duplicate fields, stray focus stops or a second activation.
3. Enable a native Japanese input method editor (IME). Type `nihon` and start conversion without confirming a candidate. Resize or rotate while candidates remain visible. Use arrows to choose and Enter to confirm. Repeat with Escape to cancel conversion. The IME should own those keys. The form must neither submit nor dismiss, and confirmed text should appear once.
4. Open the child popup before resizing, then repeat by opening it after resizing. Escape should close the child first and focus its opener. Tab and Shift+Tab should reach the parent fields. No focused control should be hidden or inert.
5. Repeat a resize during a drag and while editing in an embedded document. Include a browser without connected DOM movement. If moving content risks interrupting input, the current Surface must stay usable in view. Reverse the resize before finishing. Only the latest safe destination may appear, even if it waits until reopening. Close during a pending change and verify that nothing reopens by itself.
6. With VoiceOver off, drag the Drawer handle partway and release to cancel. Check the draft, then swipe to dismiss. Expect a single close and no submission. Reopen, enable VoiceOver and activate the close control. Check focus on the same visible trigger.

## Follow navigation and recipes with VoiceOver

Use the [Navigation Menu recipe](https://github.com/Jbmanllr/shadcn-extended/issues/423) with a different current route. Test a bare header, then a [retractable Navbar on each edge](https://github.com/Jbmanllr/shadcn-extended/issues/415). Check visible focus against the announced control at every step.

1. Activate **Products** directly, then repeat from **Menu** at the tree root. Follow **Products** → **Tools** and focus **SDK** without activating it. Rotate across a Breakpoint and back. Expect the same link, expanded ancestors and unchanged current route. **Pricing** should remain a direct link.
2. Repeat in accordion, Drilldown and nested Drawers. Check expanded states in the accordion. Use **Back** in Drilldown or dismiss the front Drawer by swiping. Each step should restore the parent opener. The bar should stay available throughout. Close and check focus on the visible section or **Menu**. Move focus off the bar and scroll to verify retraction resumes.
3. From the home page, follow **Recipes** through compact navigation. Search for `responsive dialog`, focus the recipe result and rotate. Check the query, current result and announced result kind. Open the recipe, edit a field and verify that the last action stays reachable above the keyboard. Use browser Back, then search for `date picker` and open the Popover example. Reload the deep link and verify its heading and current navigation entry.

## Check Studio with touch and keyboard

Open [Adaptive Composer Studio](https://github.com/Jbmanllr/shadcn-extended/issues/428) at `/playgrounds/adaptive` directly and from a supported recipe. Capture the preview, open settings and code views on phone and desktop. Repeat in light and dark themes, at 200% zoom, with reduced motion and with the on-screen keyboard open.

1. With the phone and preview both at 390 px, use VoiceOver to find **Live adaptive preview**, the current Breakpoint and **Edit base** without scrolling the page sideways. Open **Edit base** and choose **md** in **Edit Breakpoint**. Change **Container at md** to **DropdownMenu**. Listen for the Content adjustment and activate **Undo**. Close with **Done**, then reopen and press Escape with a keyboard. Check reading order, modal isolation and focus return. Repeat with **View code**. The example should retain its edits.
2. Edit **Project name** and **Owner role**. Select characters at offsets 1–4 in **Owner role**. Change preview width from 390 to 800 to 1,150 px and back. Check the bottom Drawer, right Sheet and Dialog against the readout. Verify the text, focus, selection and scroll at each swap. Submit once.
3. Repeat without dragging, using **Preview width in pixels**. Check that VoiceOver announces the active tier separately from any other tier being edited. Activate **Copy recipe**, then open **View code** and activate **Copy command** under **Install dependencies**. Check the confirmation for each action. Repeat a copy before its confirmation disappears and check the announcement after the second activation. Run the same form journey in the clean app and verify that the copy starts with sample data and submits the edited values once.
