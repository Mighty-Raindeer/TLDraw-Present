# Research: building a presentation system on tldraw

Date: 2026-07-13. tldraw SDK version investigated: **5.2.4** (current stable on npm, React 18/19 peer).

## Official tldraw resources reviewed

### 1. Slideshow example — fixed camera (`tldraw.dev/examples/slideshow`)

- Slides are modelled as **frame shapes** (`TLFrameShape`) laid out horizontally
  (`x = index * (width + margin)`).
- Camera is constrained with `editor.setCameraOptions({ constraints: { bounds, behavior: 'contain', initialZoom: 'fit-max', ... } })`.
- Navigation uses `editor.zoomToBounds(bounds, { animation: { duration: 500 } })`.
- `editor.sideEffects.registerBeforeChangeHandler` prevents selecting/hovering the slide frames.
- UI is injected via the `components` prop (`OnTheCanvas`, `InFrontOfTheCanvas`).

### 2. Slideshow example — free camera (`tldraw.dev/examples/slides`)

- Slides are a **custom shape** (`SlideShapeUtil` + `SlideShapeTool`, shortcut `s`).
- A `$currentSlide` atom + `computed()` signals track the active slide; `moveToSlide()` calls
  `editor.stopCameraAnimation()` then `zoomToBounds`.
- Keyboard navigation is added through `TLUiOverrides` actions bound to arrow keys.

### 3. Animation & camera APIs (verified against installed `@tldraw/editor@5.2.4` type declarations)

| API                                                    | Signature (abridged)                                                | Notes                                                                                          |
| ------------------------------------------------------ | ------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `editor.animateShape(partial, opts?)`                  | `opts: TLCameraMoveOptions` → `{ animation: { duration, easing } }` | Interpolates `x`, `y`, `opacity`, `rotation`; shape props via `ShapeUtil.getInterpolatedProps` |
| `editor.setCamera({x, y, z}, opts?)`                   | same options                                                        | `z` is zoom                                                                                    |
| `editor.zoomToBounds(bounds, opts?)`                   | `{ targetZoom, inset, animation }`                                  | used for slide navigation                                                                      |
| `editor.stopCameraAnimation()`                         | —                                                                   | must be called before starting a new camera move                                               |
| `editor.run(fn, { history: 'ignore' })`                | —                                                                   | apply store changes without polluting undo history                                             |
| `editor.resizeShape(id, scale, opts)`                  | —                                                                   | used for the scale primitive                                                                   |
| `editor.rotateShapesBy(ids, delta)`                    | —                                                                   | rotates about selection center                                                                 |
| `getSnapshot(store)` / `loadSnapshot(store, snapshot)` | —                                                                   | document (de)serialization for export/import                                                   |
| `getShapeVisibility(shape, editor)`                    | Tldraw component prop → `'hidden' \| 'inherit'`                     | official mechanism for hiding shapes via `shape.meta` — perfect for appear/disappear           |
| `EASINGS`                                              | 19 named easing functions                                           | reused by our easing table                                                                     |
| `hideUi`                                               | Tldraw component prop                                               | hides all editor chrome in presentation mode                                                   |
| `persistenceKey`                                       | Tldraw component prop                                               | automatic IndexedDB persistence of the document                                                |

## Existing open-source projects

| Project                                                                              | License                                      | Status                                                                                             | Verdict                                                                                            |
| ------------------------------------------------------------------------------------ | -------------------------------------------- | -------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| [nimeshnayaju/tlslides](https://github.com/nimeshnayaju/tlslides)                    | MIT                                          | **Explicitly unmaintained**; forks a pre-v2 tldraw monorepo (`@tlslides/tldraw`, `@tlslides/core`) | Do not fork. Its tldraw fork predates the current SDK entirely; nothing is salvageable against v5. |
| Official `slides` / `slideshow` examples (tldraw repo, `apps/examples`)              | tldraw license (examples are reference code) | Maintained with the SDK                                                                            | **Use as the foundation** for slide navigation and camera patterns.                                |
| Misc. GitHub issues (e.g. tldraw/tldraw#1853 "Add transitions in presentation mode") | —                                            | Open feature request                                                                               | Confirms no built-in animation-step system exists; we must build our own engine.                   |

**Conclusion: rebuild on the current SDK**, borrowing the official examples' camera patterns. No
maintained open-source tldraw presentation project exists that targets tldraw v3+.

## Design decisions

### Slide model: saved camera positions (model 1), not slide frames

The spec allows either model and asks us to pick after investigation. We chose **camera-based
slides**:

1. "Create a slide from the current viewport" and "update a slide's saved camera position" are
   hard requirements — they map 1:1 onto `editor.getCamera()` capture, with no proxy shape needed.
2. Camera slides can overlap and nest (zoom into a corner of a diagram for slide N+1). Frames
   force disjoint rectangular regions and reserve canvas real estate.
3. Reordering is pure metadata in both models, so frames buy nothing there.
4. Frames occupy the `frame` shape type and need side-effect handlers to stay unselectable;
   camera slides leave the canvas untouched.

Cost: no on-canvas slide outline. Mitigated by the slide navigator (jump-to-slide re-frames the
viewport exactly) and a future optional "show slide bounds" overlay. Slide bounds for overview
mode are derived from the stored camera + a reference viewport size.

### Shape animation: custom tween engine, not `editor.animateShape`

`editor.animateShape` is fine for fire-and-forget tweens but gives no handle to **cancel or
finish-immediately**, which the spec requires for race-condition handling (advancing during an
active animation must jump it to its end state). We implement a small `Animator`
(requestAnimationFrame-driven, `tick()` injectable for tests) whose handles support
`finish()`/`cancel()`. All store writes go through `editor.run(fn, { history: 'ignore' })` so
presentation playback never pollutes the user's undo stack.

### Visibility: `shape.meta.hidden` + `getShapeVisibility`

The official, documented mechanism (the tldraw docs literally use `shape.meta.hidden` as the
example). Appear/disappear toggle meta; fades tween the top-level `opacity` (0–1) property.

### State restoration: per-slide snapshots

On entering a slide (and at presentation start), the engine snapshots the animatable state
(`x`, `y`, `rotation`, `opacity`, `props`, `meta`) of every shape referenced by the slide's
actions. Reset/replay/back-navigation restore from the snapshot; exiting presentation mode
restores everything. Snapshots live only in engine memory — the persisted document is never
mutated with animation results.

### Persistence

- tldraw document: `persistenceKey` (IndexedDB, automatic).
- Presentation data (slides/steps/settings): Zustand store persisted to `localStorage`.
- Export/import: one JSON file containing `{ formatVersion, presentation, document }`, validated
  with zod and passed through a migration pipeline keyed on `formatVersion`.

### Stack

React 19 + TypeScript (strict) + Vite 7 + tldraw 5.2.4 + Zustand 5 (app state) + zod 4
(import validation) + Vitest 3 (unit) + Playwright (e2e) + ESLint 9 flat config + Prettier.
