# ADR-0025: Share React mounts in client unit tests

**Accepted on 2026-12-13.** Complements the test boundaries in [ADR-0004](0004-registry-architecture-and-verification.md).

## Decision

Keep Node as the default environment for pure logic, store lifetimes, bundling and server rendering. Put a mounted unit interaction in a separate file with `// @vitest-environment jsdom`. Import `createTestRoot` or `renderHook` from [the unit fixture](../../tests/setup/react-client.ts). The fixture creates a connected container and registers cleanup before rendering. It restores the previous React test environment even if the render fails. Explicit unmount is available for assertions about disposal.

Use DOM methods and events to operate controls. Supply deterministic inputs where the environment cannot provide them, such as a media query change, a bounding rectangle or completion of an animation. Keep state for those inputs local to the test. A fake viewport can prove that a subscription saw the new width. It cannot prove a real CSS breakpoint or layout.

## Alternatives and consequences

Sixteen unit files created their own React roots. Several simulated a document and some reached into private React properties. Sharing a simulated document would leave the project responsible for implementing event bubbling, input updates and form ownership. Running every unit case in jsdom would hide server paths that depend on the absence of `window`.

T1 lint restricts static imports of `createRoot` in root TypeScript unit suites. The setup directory, hydration and browser projects have separate responsibilities. Browser tests still cover focus trapping, CSS layout, real input and gestures, accessibility and overflow measurements. Keep the [device checklist](../testing/adaptive-device-checks.md) for claims about physical hardware and assistive technology.
