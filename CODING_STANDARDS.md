# Coding Standards

Judgement-based review criteria for `code-review`. Mechanical checks belong in ESLint, `deslop-please`, and `scripts/check-registry-invariants.mjs` rather than here. When adding AST validators under `scripts/lib/invariants/css-invariants.mjs` (or `tests/unit/registry/`), resolve bindings lexically with parameter-shadowing checks, unwrap TypeScript type expressions (`as`/`satisfies`), handle computed keys, and include negative tests covering same-file `const` bindings, hoisted JSX variables, cross-function non-interference, and same-file duplicate violations.

## 1. Cancelable veto ordering, `<form>` reset symmetry & stable reset effects

- Invoke cancelable callbacks (`onOpenChange`, `onInputValueChange`) **before** mutating uncontrolled state, and skip the mutation when `details.isCanceled` is true.
- Keep consumer callback refs up to date without putting inline callback identity in reset or synchronization `useEffect` dependency arrays; a re-render with a fresh inline handler must never re-fire a reset effect.
- On form-integrated pickers, derive native `<form>` reset text from the controlled value when controlled (never `initialDefaultValueRef`), honor HTML `form` attribute precedence over ancestor `<form>`, and clear stale `ChangeEventDetails` refs before programmatic clear, cancel, or reset.

## 2. Portal keyboard bubbling isolation

- Adapted `listbox`, `menu`, and picker `onKeyDown` handlers must ignore events bubbling from nested React portals or editable targets (`input`, `textarea`, `select`, `contentEditable`) so inner overlays and text fields own their keystrokes.

## 3. Single `aria-live` source & post-transition boundary state

- Emit at most one `aria-live` announcement per state transition — never pair `actions.announce(...)` with a duplicate `<p role="status">` live region for the same event.
- Pass **post-transition** state (not a stale pre-update closure) to boundary callbacks such as `onSelectionLimit`, commit, and reset handlers.

## 4. Custom `render` parity, WCAG naming & contrast

- Support both element and function forms of Base UI's `render` prop with full parity: preserve `ref`, merged `...props`, semantic attributes (`href`, ARIA), and `data-*-part` attributes.
- When a `Title` part supports function-form `render={(props) => <h4 {...props} id="..." />}`, sync the mounted DOM element's `id` so `aria-labelledby` stays wired; scope DOM-sync state (for example `mountedIdState`) to `(render, fallbackId)` and never feed the derived mounted DOM `id` back into the native rendered `id` prop (prevents sticky feedback loops when `render` changes or is removed).
- Ensure interactive `render` elements with visible text include that text inside their `aria-label` (WCAG 2.5.3 `label-content-name-mismatch`).
- Verify WCAG AA text contrast (≥ 4.5:1) on tinted or elevated surfaces (`bg-muted`, `bg-sidebar`, `bg-secondary`, segmented tracks/pills) in both light and dark modes — pair tinted surfaces with higher-contrast foreground alphas (for example `text-foreground/75`, `text-sidebar-foreground/80`) rather than `text-muted-foreground` when contrast drops below AA.

## 5. CSS custom-property cascade gating, safe-area deduplication & `pre-release` discipline

- Gate conditional layout/inset defaults with CSS custom properties (for example `--responsive-overlay-bottom-inset`) rather than high-specificity `:has()`/`data-*` utilities so consumer `cn()` overrides retain cascade precedence. Deduplicate safe-area padding across nested bar or overlay providers.
- Because this repository is `pre-release`, replace interfaces and data shapes in place and delete unused exports, internal leaks, and legacy compatibility shims immediately rather than keeping dead code or deferring cleanup.

## 6. Registration-based slot overrides

- When coordinating compound parts via context or effect registration, keep a single stable root element type (never swap host vs primitive root types after `useLayoutEffect`, which remounts the subtree) and guard fallback ref cleanup against live ownership so unmounting a fallback trigger cannot clobber a newly registered custom ref. This prohibition is distinct from intentional render-time **Surface Swaps** between distinct overlay roots across **Breakpoints** (per [ADR-0018](docs/adr/0018-adaptive-three-brick-architecture-and-surface-split-foundations.md)), which are driven by breakpoint state rather than post-commit `useLayoutEffect` child registration.

## 7. Split-context memoization & identity fast-paths

- When stabilizing a derived reference across split contexts or store slices (for example `NavbarLayoutContext` / `NavbarScrollContext` or `CommandPanelMetaContext` / `CommandPanelActionsContext`), wire the same stabilized reference into every sibling snapshot and keep presence checks (`Object.hasOwn(...)` with `!== undefined`) aligned with the equality comparator.
- Reference-equality fast-paths over caller-owned option or record objects must verify full key-list length and order (not only previously cached keys) so in-place key additions, deletions, or mutations cannot be skipped.

## 8. Committed-value form serialization, controlled `open` symmetry & IME composition guards

- Serialize `<form>` values and enforce `required` / `setCustomValidity` strictly from `committedValue` (never leak an uncommitted **Staged Draft** via an inner Base UI root's `name` or `<Field.Root name>` before Apply); align HTML `<form>` ownership identically across DOM submission, partial-validity delegation (delegate to a visible `<input>` only when connected, `willValidate`, and sharing the same non-null owning `.form` as the proxy), and `reset` listeners (`form` omitted → ancestor `<form>`; `form=""` → dissociated).
- On controlled overlays (`open !== undefined`), distinguish dismissal _requests_ from actual _transitions_: if the parent keeps `open={true}`, preserve **Staged Draft**, **Partial Selection**, uncommitted text inputs, search query, and drilldown stack without invoking `onCancel` or auto-committing; on external `open: true → false`, discard/reset once silently without invoking `onCancel` or `onValueChange`.
- Guard text-input key handlers (`Enter`, `Escape`, `Arrow*`, `Backspace`) against active IME composition (`event.nativeEvent.isComposing || event.keyCode === 229`).
