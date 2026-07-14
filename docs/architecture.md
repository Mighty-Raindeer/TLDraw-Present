# Architecture

## Layers

```
┌─────────────────────────────────────────────────────────────┐
│ React UI                                                    │
│  editor/   TopBar, SlideNavigator, StepPanel, PropertiesPanel│
│  presentation/PresentationOverlay (HUD, blanks, overview)   │
├─────────────────────────────────────────────────────────────┤
│ State (Zustand)                                             │
│  state/presentationStore  – presentation doc + settings     │
│                             (persisted to localStorage)     │
│  state/playbackStore      – live playback state mirror      │
│  state/operations         – pure document operations        │
├─────────────────────────────────────────────────────────────┤
│ Presentation engine (no React, no tldraw imports)           │
│  presentation/engine        – PresentationEngine            │
│  presentation/actionRunner  – executes action trees         │
│  presentation/stepPreviewer – editor-mode step preview      │
│  animations/animator        – tween/delay handles           │
│  animations/easings                                        │
├─────────────────────────────────────────────────────────────┤
│ Ports & adapters                                            │
│  presentation/editorPort  – engine's view of the canvas     │
│  presentation/tldrawPort  – adapts a real tldraw Editor     │
│  presentation/controller  – keyboard/fullscreen/click glue  │
├─────────────────────────────────────────────────────────────┤
│ Schemas & storage                                           │
│  schemas/presentation – types + helpers (single source)     │
│  schemas/validation   – zod schemas for imports             │
│  schemas/migrations   – formatVersion migration pipeline    │
│  storage/exportImport – JSON export/import                  │
│  storage/example      – seeded 3-slide demo                 │
└─────────────────────────────────────────────────────────────┘
```

## Key decisions

### The engine is tldraw-free

`PresentationEngine` talks to a `PresentationEditorPort` interface
(`getShapeState`, `updateShapes`, `resizeShapeBy`, `rotateShapesBy`,
`getCamera`, `setCamera`). `TldrawEditorPort` adapts the real editor;
unit tests use an in-memory `MockPort`. This keeps every playback rule —
ordering, timers, restoration, race handling — testable in milliseconds
without a browser.

### Slides are saved cameras, not frames

A slide stores `{ x, y, zoom }` captured from the viewport. See
`docs/research.md` for the comparison with frame-shape slides. Jumping to a
slide is a camera tween; slide regions may overlap or nest freely.

### Document safety

- All playback mutations run through `editor.run(fn, { history: 'ignore' })`
  (in the adapter), so presenting never pollutes undo/redo.
- The engine snapshots each touched shape's animatable state (`x`, `y`,
  `rotation`, `opacity`, `props`, `meta`) the first time a slide references
  it. Slide re-entry, reset, backward navigation, and presentation end all
  restore from those snapshots.
- Visibility uses `shape.meta.hidden` + the `getShapeVisibility` prop on
  `<Tldraw>` — the documented tldraw mechanism — so nothing is deleted or
  recreated to hide a shape.
- The editor is set read-only while presenting, and a full-canvas overlay
  (configurable) blocks pointer events from reaching shapes.

### Input policy (race conditions)

- `next()` during an animation **finishes it immediately** (all active tweens
  jump to their end state; remaining actions in the step apply instantly).
  It does not queue another advance.
- `next()` while a timer step is pending cancels the timer and plays that
  step immediately.
- `previous()` and slide exits **cancel** animations without applying end
  states, then rebuild the target state from snapshots: reset to initial
  state, then instant-apply steps `0..k-1`.
- Entering the previous slide lands it fully played.

### Timers

A timer step arms only after the preceding step completes (or after slide
entry for step 0). The pending handle is cancelled on slide exit, backward
navigation, reset, and presentation end, and re-armed exactly once on replay —
so timers never leak, double-fire, or fire after navigating backward.

## Data flow

1. Editing writes to `presentationStore` via pure functions in
   `state/operations.ts`; zustand-persist saves to localStorage. The canvas
   itself is persisted by tldraw (`persistenceKey` → IndexedDB).
2. `Present` → `PresentationController.start()` loads the presentation into
   the engine, binds window key handlers, requests fullscreen, and enters
   slide 0.
3. Engine events → `playbackStore` → React overlay re-renders (HUD, blanks,
   overview).
4. Export bundles `{ formatVersion, presentation, document }`; import
   validates with zod, migrates by `formatVersion`, then loads both stores.

## Testing

- `tests/unit` (Vitest, jsdom): engine behavior against `MockPort` with a
  `ManualDriver` clock — no real timers or rAF, fully deterministic.
- `tests/e2e` (Playwright): drives the real app against the seeded example —
  slide creation, presenting, keyboard/mouse navigation, timers, blanks,
  overview, persistence across reloads.
