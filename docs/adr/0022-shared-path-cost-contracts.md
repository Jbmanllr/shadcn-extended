# ADR-0022: Cost contracts for shared paths

**Accepted on 2026-12-12.** A search field can change the width of two lists in the same header on every frame of an animation. Measuring every link on every frame would repeat layout work for both lists. We budget the operations each list requests, independently of browser speed.

## Shared paths

| Path                                          | Unit                           | Owner module                               | Cost contract                                                                                                                                                                                                               | [Quality register](../testing.md#quality-register) rows |
| --------------------------------------------- | ------------------------------ | ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| [Overflow measurement](#overflow-measurement) | One update of one mounted list | Shared overflow measurement module in Core | One observer per list lifetime. At most one read per affected box and one style snapshot per affected source. Zero layout or style reads and zero configuration builds on width-only updates. Zero subscriptions per entry. | OV1, OV2, OV3, OV4, OV5, OV6                            |

## Overflow measurement

[Navigation Overflow](0021-navigation-overflow.md) and the width-based breadcrumb in [#434](https://github.com/Jbmanllr/shadcn-extended/issues/434) share a measurement module. Its interface takes the allocated inline size, ordered entries, invalidations and a fitting policy. It returns the visible and hidden ranges. The counts below are part of that interface. Both extensions are planned.

The Style Target supplies access to the rendered row and applies the result. A new list supplies its policy and identifies the boxes and spacing it contributes. All measurements go through the owner. Navigation keeps a leading sequence. Breadcrumb keeps the current page and folds a range of ancestors. Neither policy reads the DOM. The count-based `useBreadcrumbCollapse` remains independent.

### What the owner counts

1. **Observe once (OV1).** Each mounted list owns its cache and one live `ResizeObserver` for the available width. Keep it across updates and Surface Swaps. Disconnect it on teardown. Before hydration or without width-based overflow, the path does no work.
2. **Measure affected inputs (OV2, OV3).** Batch invalidations before applying layout changes. Read the inline size of each affected box at most once per batch. A top-level section counts as one box. Include the trigger and relevant separators. Read computed style at most once per affected source for spacing and other fit inputs. Reuse unchanged results. A font or theme change can invalidate the whole row.
3. **Fit from cached sizes (OV4, OV5).** When only the allocation changes, use the width delivered by the observer. Reread no geometry or styles, even when entries move. Reuse the resolved configuration. A scan of cached numbers is allowed. A real change to sizing styles, such as a container rule changing the gap, is a separate invalidation.
4. **Keep responsive work per list (OV6).** The optional controller chooses the overflow Surface. Entries add no Breakpoint subscriptions or media listeners. The standalone dropdown needs no adaptive controller.

A hidden link whose label changes needs its width in the row. A non-interactive measurement may reproduce the label's sizing without mounting a second link, invoking its router, copying its ID or attaching its ref. If reliable sizes are unavailable, keep the full row scrollable until measurement succeeds.

### Scale and verification

Six links and a trigger need at most seven initial box reads. Each subsequent width-only update needs zero, even across three consecutive changes that hide and restore links. A trail with five items, four separators and a trigger needs at most ten initial box reads. Identical separators can share a measurement. These examples impose no limit on list length.

Count work separately by list and update, including when both lists share a header. Exclude the test's own reads and unrelated popup positioning by Base UI. Keep [Overlay Session](0020-overlay-session-continuity.md) behavior intact. The register records which limits have executable checks. Changing the owner, the rule for adding a list or a ceiling requires an ADR decision.
