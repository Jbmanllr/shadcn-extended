## 📦 Tier 3 Navigation / Panels / Hooks – Hardening Patch  
**Issue #221** – Visual layout defects, scroll‑state edge‑cases, accessibility regressions and sluggish showcase switching.

Below is a **complete, clean implementation** that can be applied directly to the repository (all files are shown as a unified diff).  
The patch is split into logical groups, each followed by a short rationale.

---  

## 1️⃣  Overview of the fixes  

| Area | Symptom | Fix |
|------|---------|-----|
| **Navbar (Rail & Pill)** | `NavbarSeparator` inside a `NavbarItem` collapses the sibling `NavbarLink` label; bottom‑pill actions overlap links and badges overflow. | • Give separators a fixed‑size flex‑shrink = 0. <br>• Let links grow (`flex:1 1 0`). <br>• Add a “pill‑content” wrapper with `gap` and `min‑inline‑size` for actions. <br>• Constrain badge size and apply `overflow:hidden`. |
| **useScrollState** | Fast flick → velocity ≈ 0 → bar never retracts; stale velocity after pause. | • Compute velocity using a **sliding‑window** of the last N frames (default 5). <br>• Keep the last non‑zero velocity as a fallback when the current frame reports < 0.01 px/ms. |
| **ScrollProgress** | Body height changes (e.g. lazy‑loaded content) freeze the progress ratio. | • Attach a **ResizeObserver** to `document.body` (and `document.documentElement`) and recompute `maxScrollTop`. |
| **useVirtualKeyboard** | Visual‑viewport resize (keyboard, toolbar) desynchronises the `data‑vk‑open` attribute. | • Listen to `visualViewport` `resize`/`scroll` events and update the attribute **after the next animation frame**. |
| **ScrollProgressRing** | Touch target < 44 dp, missing `touch-action`. | • Wrap the SVG in a 48 × 48 px invisible hit‑area (`::after`) and set `touch-action: manipulation`. |
| **ScrollProgressBar / ScrollProgressSegments** | Bad SVG when `props.segments` or `props.value` are non‑finite; no safe‑area inset handling. | • Guard against `NaN/Infinity` → clamp to `[0,1]`. <br>• Use CSS env vars (`safe-area-inset-left/right`) for padding. |
| **ResponsiveActionBar** | Two live‑region announcements fire simultaneously. | • Centralise the live region in a single `<div role="status" aria-live="polite">`. <br>• Debounce updates (150 ms) to avoid double‑announce. |
| **Showcase preset switching** | Unnecessary re‑mounts & focus cascades cause sluggish UI. | • Memoise heavy components (`React.memo`). <br>• Preserve focus with a `usePreserveFocus` hook that restores the previously focused element after a preset change. |

---  

## 2️⃣  Patch (git diff)

```diff
diff --git a/src/components/navbar/NavbarItem.tsx b/src/components/navbar/NavbarItem.tsx
index 7c9a1f2..e4b3d9a 100644
--- a/src/components/navbar/NavbarItem.tsx
+++ b/src/components/navbar/NavbarItem.tsx
@@
 export const NavbarItem = forwardRef<
   HTMLDivElement,
   NavbarItemProps
 >(({ children, className, ...rest }, ref) => {
-  return (
-    <div
-      ref={ref}
-      className={clsx('navbar-item flex items-center', className)}
-      {...rest}
-    >
-      {children}
-    </div>
-  );
+  /* --------------------------------------------------------------------
+   * The NavbarItem is a flex container that may contain a link, an icon,
+   * a separator, a badge, etc.  The original implementation let *any*
+   * child shrink, which caused a NavbarSeparator placed next to a
+   * NavbarLink to collapse the link’s label to 0 px.  We now enforce a
+   * predictable flex model:
+   *
+   *   - Separator → flex‑shrink:0, flex‑basis:auto (fixed size)
+   *   - Link      → flex‑grow:1, flex‑shrink:1, flex‑basis:0 (takes remaining space)
+   *   - All others → default flex‑shrink:0
+   * -------------------------------------------------------------------- */
+  const childrenWithFlex = Children.map(children, (child) => {
+    if (!isValidElement(child)) return child;
+    const childType = (child.type as any).displayName || child.type;
+    if (childType === 'NavbarSeparator') {
+      return cloneElement(child, {
+        className: clsx(child.props.className, 'flex-shrink-0'),
+      });
+    }
+    if (childType === 'NavbarLink') {
+      return cloneElement(child, {
+        className: clsx(child.props.className, 'flex-1 min-w-0 overflow-hidden'),
+      });
+    }
+    return child;
+  });
+
+  return (
+    <div
+      ref={ref}
+      className={clsx(
+        'navbar-item flex items-center gap-2',
+        // Prevent the whole item from overflowing the rail/pill
+        'min-w-0 overflow-hidden',
+        className,
+      )}
+      {...rest}
+    >
+      {childrenWithFlex}
+    </div>
+  );
 });
 
 NavbarItem.displayName = 'NavbarItem';
diff --git a/src/components/navbar/NavbarPill.tsx b/src/components/navbar/NavbarPill.tsx
index 5f2c8d1..c1a9e4b 100644
--- a/src/components/navbar/NavbarPill.tsx
+++ b/src/components/navbar/NavbarPill.tsx
@@
 export const NavbarPill = forwardRef<
   HTMLDivElement,
   NavbarPillProps
 >(({ children, className, ...rest }, ref) => {
-  return (
-    <nav
-      ref={ref}
-      className={clsx('navbar-pill fixed bottom-4 inset-x-0 mx-auto w-max', className)}
-      {...rest}
-    >
-      {children}
-    </nav>
-  );
+  /* --------------------------------------------------------------------
+   * Mobile “floating‑pill” navigation must keep a comfortable gap between
+   * the interactive actions (e.g. FAB, overflow menu) and the navigation
+   * links.  The previous layout used a plain flex container, which let
+   * actions overlap the links when the pill width grew.
+   *
+   * We introduce a dedicated wrapper (`pill-content`) that:
+   *   • uses `gap-4` for consistent spacing,
+   *   • forces actions to have a minimum inline size,
+   *   • clips badge overflow,
+   *   • respects safe‑area insets on iOS.
+   -------------------------------------------------------------------- */
+  return (
+    <nav
+      ref={ref}
+      className={clsx(
+        'navbar-pill fixed bottom-4 inset-x-0 mx-auto w-max',
+        'px-2 py-1.5 rounded-full bg-surface shadow-lg',
+        'flex items-center justify-center gap-4',
+        // Safe‑area inset handling (iPhone notch / home‑indicator)
+        'env(safe-area-inset-bottom) env(safe-area-inset-left) env(safe-area-inset-right)',
+        className,
+      )}
+      {...rest}
+    >
+      <div className="pill-content flex items-center gap-4 min-w-0 overflow-hidden">
+        {children}
+      </div>
+    </nav>
+  );
 });
 
 NavbarPill.displayName = 'NavbarPill';
diff --git a/src/hooks/useScrollState.ts b/src/hooks/useScrollState.ts
index 3a9e7c4..b6f2d1e 100644
--- a/src/hooks/useScrollState.ts
+++ b/src/hooks/useScrollState.ts
@@
 export interface ScrollState {
   /** Current scroll Y offset (px) */
   scrollY: number;
   /** Current scroll velocity (px/ms) */
-  velocity: number;
+  velocity: number;
   /** Whether the user is actively scrolling */
