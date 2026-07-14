# Animation engine

## Building blocks

### `Animator` (`src/animations/animator.ts`)

A requestAnimationFrame tween/delay engine. Every `tween()`/`delay()` returns
an `AnimationHandle`:

- `done: Promise<boolean>` — resolves `true` if the animation reached its end
  state, `false` if cancelled. Never rejects.
- `finish()` — jump to the end (`onUpdate(1)`) and resolve now.
- `cancel()` — stop without applying the end state.

The clock/scheduler is injectable (`AnimatorDriver`), which is how unit tests
drive animations deterministically (`ManualDriver` in `tests/unit/helpers.ts`).

Why not `editor.animateShape`? tldraw's animations are fire-and-forget: there
is no handle to finish-immediately or cancel a specific animation, which the
input policy requires.

### `RunContext` + action runner (`src/presentation/actionRunner.ts`)

One `RunContext` represents a single "run" (one step's actions, or a slide's
camera transition). It tracks every active handle and exposes:

- `skip()` — sets `skipped`, finishes all active handles; every _remaining_
  action in the run applies its end state synchronously via
  `applyActionInstant`.
- `cancel()` — sets `cancelled`, cancels handles; the runner stops without
  applying end states (the engine restores from snapshots afterwards).

Every leaf action has two code paths:

1. `runAction` — animated (creates tweens/delays through the context).
2. `applyActionInstant` — synchronous end state. Also used to fast-forward
   steps during backward navigation and `enterSlide(..., { playAll: true })`.

Design rule for new actions: the instant path must produce exactly the same
final state as the animated path.

### `PresentationEngine` (`src/presentation/engine.ts`)

State machine holding: sorted slides, current slide index, `stepsCompleted`,
the active `RunContext`, the pending timer handle, and the snapshot map.

```
next():
  run active?        -> run.skip()                (finish, don't queue)
  timer pending?     -> cancel timer, play that step now
  steps remaining?   -> play next step
  more slides?       -> enterSlide(i + 1)
  else               -> endPresentation()

previous():
  cancel run + timer
  stepsCompleted > 0 -> restore slide, instant-apply steps 0..k-1
  else               -> enterSlide(i - 1, { playAll: true })
```

Snapshots: `originalStates` maps shape id → `{ x, y, rotation, opacity,
props, meta }`, captured the first time any slide references the shape.
`restoreShapes` writes the snapshot back (explicitly clearing `meta.hidden`,
since tldraw merges meta partials). `endPresentation()` restores every
snapshot taken during the session.

Timers: `maybeScheduleTimer()` arms the next step's delay only after a step
completes (or on slide entry/reset). It is deliberately **not** called after
`previous()`, so timers never fire while navigating backward. The handle
identity check (`this.pendingTimer !== handle`) prevents double-fires when a
slide is replayed.

## Adding a new animation primitive

1. **Schema** (`src/schemas/presentation.ts`): add the interface to the
   `AnimationAction` union; add a default duration in
   `DEFAULT_ACTION_DURATION_MS` if tweened. Update
   `collectActionTargets`/`collectInitiallyHiddenTargets` if the action
   affects targets/visibility.
2. **Validation** (`src/schemas/validation.ts`): add a zod variant to the
   discriminated union.
3. **Runner** (`src/presentation/actionRunner.ts`): implement both
   `runAction` and `applyActionInstant` branches. Capture start values when
   the action _runs_ (not when it is authored), mutate only through the port,
   and make sure the tween's `onUpdate(1)` lands exactly on the end state.
4. **Editor UI** (`src/editor/StepPanel.tsx` `ADDABLE_ACTIONS` +
   `buildAction`, `src/editor/PropertiesPanel.tsx` field editors,
   `src/utils/describeAction.ts` label).
5. **Tests** (`tests/unit/engine.test.ts`): animated path, instant path
   (via `previous()`), and restoration.

If the action needs a canvas capability the port lacks, extend
`PresentationEditorPort`, implement it in `TldrawEditorPort`, and mirror it in
the test `MockPort`.

## Known behaviors and tradeoffs

- Scale/rotate/highlight tween by applying **relative deltas per frame**
  (`resizeShapeBy`, `rotateShapesBy`); the final frame applies the exact
  remaining factor, and snapshots repair any residual drift on reset.
- `highlight`'s pulse is geometry-neutral (returns to scale 1), so its
  instant path is just the color change.
- Camera tweens set the camera immediately every frame
  (`setCamera({ immediate: true })`), bypassing tldraw's own camera
  animation so the handles stay in control.
- Reduced-motion preferences are not consulted yet (future work; tldraw's
  `editor.user.getAnimationSpeed()` would be the hook).
