# Presentation JSON schema

The presentation format is designed so other programs (including AI agents)
can generate or edit presentations without the graphical editor: stable ids,
explicit discriminated-union actions, and a version field.

Current `formatVersion` / `presentation.version`: **1**.

## Export file

```json
{
  "formatVersion": 1,
  "presentation": { ... },
  "document": { ...tldraw snapshot (optional)... }
}
```

`document` is the tldraw store snapshot (`getSnapshot(editor.store)`). If you
generate presentations programmatically against an existing canvas, you can
omit it — importing then only replaces the slide/animation data.

## Presentation

```jsonc
{
  "id": "presentation-example",
  "title": "Example Presentation",
  "version": 1,
  "slides": [/* SlideDefinition[] */],
}
```

## Slide

```jsonc
{
  "id": "slide-1",
  "name": "Introduction",
  "order": 0, // play order; keep contiguous from 0
  "camera": { "x": 0, "y": 0, "zoom": 1 },
  "steps": [/* AnimationStep[] */],
  "notes": "Speaker notes (optional)",
  "transitionMs": 500, // camera transition into this slide (optional)
}
```

`camera` is a tldraw camera: the page point `p` appears at screen position
`(p + camera) * zoom`. Capture cameras from a real viewport ("Slide from
view" in the editor) for best results.

## Step

```jsonc
{
  "id": "step-1",
  "order": 0,
  "trigger": { "type": "click" }, // or { "type": "timer", "delayMs": 1000 }
  "actions": [/* AnimationAction[] */], // run sequentially
}
```

- `click` steps wait for the presenter (click / Space / Enter / →).
- `timer` steps fire `delayMs` after the previous step finishes (or after
  slide entry for the first step).
- Actions within a step run **sequentially**; use a `parallel` action to run
  several at once.

## Actions

Common tween fields (all optional): `durationMs`, `delayMs`,
`easing` ∈ `linear | ease-in | ease-out | ease-in-out | ease-in-cubic |
ease-out-cubic | ease-in-out-cubic`.

| Type        | Fields                               | Effect                                            |
| ----------- | ------------------------------------ | ------------------------------------------------- |
| `appear`    | `targetShapeIds`                     | Show instantly                                    |
| `disappear` | `targetShapeIds`                     | Hide instantly                                    |
| `fadeIn`    | `targetShapeIds` + tween             | Show, animating opacity 0 → original              |
| `fadeOut`   | `targetShapeIds` + tween             | Animate opacity → 0, then hide                    |
| `move`      | `targetShapeIds`, `dx`, `dy` + tween | Translate by page-space offset                    |
| `scale`     | `targetShapeIds`, `scale` + tween    | Resize by factor around each shape's center       |
| `rotate`    | `targetShapeIds`, `degrees` + tween  | Rotate around the targets' combined center        |
| `highlight` | `targetShapeIds`, `color?` + tween   | Scale pulse + set tldraw color until slide reset  |
| `camera`    | `camera: { x?, y?, zoom? }` + tween  | Animate camera; omitted fields keep current value |
| `wait`      | `durationMs`                         | Pause (useful inside sequences)                   |
| `parallel`  | `actions[]`                          | Run children concurrently                         |
| `sequence`  | `actions[]`                          | Run children in order (groups nest arbitrarily)   |

`targetShapeIds` are tldraw shape ids (`"shape:..."`). Ids that no longer
exist are skipped silently, so deleting a shape never breaks playback.

### Initial state

Shapes whose **first** visibility-affecting action in a slide is `appear` or
`fadeIn` automatically start that slide hidden. Shapes whose first action is
`disappear`/`fadeOut` start visible. No explicit initial-state block is
needed.

## Validation and migrations

Imports are validated with zod (`src/schemas/validation.ts`): unknown action
types, malformed cameras, duplicate slide/step ids, and negative
durations are rejected with readable messages.

Files with an older `formatVersion` pass through the migration pipeline in
`src/schemas/migrations.ts` (one function per version bump) before
validation. Files with a **newer** version than the app supports are rejected
rather than guessed at.

## Complete minimal example

```json
{
  "formatVersion": 1,
  "presentation": {
    "id": "p-demo",
    "title": "Demo",
    "version": 1,
    "slides": [
      {
        "id": "slide-1",
        "name": "Intro",
        "order": 0,
        "camera": { "x": 0, "y": 0, "zoom": 1 },
        "steps": [
          {
            "id": "step-1",
            "order": 0,
            "trigger": { "type": "click" },
            "actions": [
              {
                "type": "fadeIn",
                "targetShapeIds": ["shape:title"],
                "durationMs": 500,
                "easing": "ease-out"
              }
            ]
          },
          {
            "id": "step-2",
            "order": 1,
            "trigger": { "type": "timer", "delayMs": 1000 },
            "actions": [
              {
                "type": "parallel",
                "actions": [
                  { "type": "appear", "targetShapeIds": ["shape:a"] },
                  { "type": "camera", "camera": { "zoom": 2 }, "durationMs": 800 }
                ]
              }
            ]
          }
        ]
      }
    ]
  }
}
```
