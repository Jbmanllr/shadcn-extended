# Coding Standards

Judgement-based review criteria for `code-review` / `review-standards`. Mechanical checks belong in ESLint, `deslop-please`, and `scripts/check-registry-invariants.mjs` rather than here.

## 1. Cancelable veto ordering & stable reset effects

- Invoke cancelable callbacks (`onOpenChange`, `onInputValueChange`) **before** mutating uncontrolled state, and skip the mutation when `details.isCanceled` is true.
- Keep consumer callback refs up to date without putting inline callback identity in reset or synchronization `useEffect` dependency arrays; a re-render with a fresh inline handler must never re-fire a reset effect.

## 2. Portal keyboard bubbling isolation

- Adapted `listbox`, `menu`, and picker `onKeyDown` handlers must ignore events bubbling from nested React portals or editable targets (`input`, `textarea`, `select`, `contentEditable`) so inner overlays and text fields own their keystrokes.

## 3. Single `aria-live` source & post-transition boundary state

- Emit at most one `aria-live` announcement per state transition — never pair `actions.announce(...)` with a duplicate `<p role="status">` live region for the same event.
- Pass **post-transition** state (not a stale pre-update closure) to boundary callbacks such as `onSelectionLimit`, commit, and reset handlers.

## 4. Custom `render` parity & zero static JSX inspection

- Support both element and function forms of Base UI's `render` prop with full parity: preserve `ref`, merged `...props`, semantic attributes (`href`, ARIA), and `data-*-part` attributes.
- Coordinate compound components through context or registration rather than static JSX child inspection (`containsElementOfType` / `React.Children` scans), which breaks when consumers wrap or compose children.

## 5. Single inset-padding owner & `pre-release` zero-shim discipline

- Assign bottom safe-area and virtual-keyboard padding (`safe-area-inset-bottom`, `--drawer-keyboard-inset`) to exactly one owner — never double-apply across an outer `Responsive*Content` shell and an inner `ResponsivePickerFrame`.
- Because this repository is `pre-release`, replace interfaces and data shapes in place and delete unused exports, internal leaks, and legacy compatibility shims immediately rather than keeping dead code or deferring cleanup.
