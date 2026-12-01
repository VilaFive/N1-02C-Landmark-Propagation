# VF-043 local adapter

CVAT 2.83.0 only; reads the public `cvatUI.registerComponent` entrypoint and its
`globalStateDidUpdate` callback. No private Redux/React hooks, native mutations,
auto-save, or network calls beyond same-origin `/api/server/about`.

- `vf50.ts`: validate all seven names, 50 semantic IDs, runtime label/node IDs and edges.
- `live.ts`: explicit job/driver permissions, frame mapping, immutable snapshots and revision invalidation.
- `cvat-plugin.ts`: lifecycle, empty-job detection and native unsaved annotation updates.
- `getMetadata()` retains native skeleton/element identities, original frame and taxonomy.
- `getState()` implements the existing read-only adapter contract. Native points remain `review`, never inferred reviewed seed/gold. Partial annotations stay partial; ambiguous driver groups fail closed.

Build with `npm run build`. Run tests only in this worktree (Node's default test
discovery also descends into ignored sibling worktrees):

```powershell
$Vf43Tests = @(rg --files extension/tests packages/qc-core/tests -g '*.test.mjs')
node --test @Vf43Tests
node research/lead-adapter/build_local.mjs
```

`build_local.mjs` reads ignored local preparation records and generates
`.local/vf043-extension`, an unpacked localhost-only MV3 verification package.
Load that directory in Chrome/Edge, then open an approved local CVAT job. No UI
controls are injected. Runtime integration handle: `window.vilaFiveVF043.adapter`.
The shared extension manifest, UI and contracts are unchanged.

`prepare_local.py --approved-local-dmd` requires explicit local-data permission
and ignored `.local/vf043/accounts.json`. It creates separate full-sequence and
four-image gold tasks, verifies uploaded frame ordering and tests that the tracker
account receives 403/404 for gold. It generates no real annotation. Use separate
non-admin tracker/gold owners; an administrator is not a gold isolation boundary.

Explicit browser verification (already installed Playwright/Chromium, no install):

```text
node research/lead-adapter/verify_local.mjs <playwright-index.mjs> <chromium.exe>
```

That test writes fixtures only in its named synthetic task. It verifies actual
MV3 loading, all 50 IDs, visibility, native drag before Save, Undo, navigation,
empty authorized sequence jobs and server-side gold denial. Real labels remain empty.
Local evidence, account details, images, job IDs and frame mappings stay ignored.

Limits: no pixel capture, viewport transform, tracking, apply or UI integration.
Metadata/frame reads work on the tested version; unsupported origin/job/version,
filtered annotations, missing mapping or ambiguous driver identity fail closed.
After dispose, the public CVAT callback becomes inert (this version exposes no
plugin unregister API). Refresh the page after reloading an unpacked extension.

Interface provenance, inspected in the installed v2.83.0 source:
`cvat-ui/src/components/plugins-entrypoint.tsx`, `cvat-ui/src/cvat-store.ts`,
`cvat-core/src/labels.ts`, `object-state.ts` and `frames.ts`. No third-party code copied.
