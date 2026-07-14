import { useValue, type Editor } from 'tldraw'
import {
  sortedSlides,
  type AnimationAction,
  type EasingName,
  type HighlightColor,
  type TweenOptions,
} from '../schemas/presentation'
import { usePresentationStore } from '../state/presentationStore'
import { getCameraState } from '../utils/camera'

const EASINGS: EasingName[] = [
  'linear',
  'ease-in',
  'ease-out',
  'ease-in-out',
  'ease-in-cubic',
  'ease-out-cubic',
  'ease-in-out-cubic',
]

const HIGHLIGHT_COLORS: HighlightColor[] = [
  'red',
  'light-red',
  'blue',
  'light-blue',
  'green',
  'light-green',
  'orange',
  'yellow',
  'violet',
  'light-violet',
  'black',
  'grey',
  'white',
]

function NumberField({
  label,
  value,
  onChange,
  step = 1,
}: {
  label: string
  value: number
  onChange: (value: number) => void
  step?: number
}) {
  return (
    <label className="prop-field">
      <span>{label}</span>
      <input
        type="number"
        step={step}
        value={value}
        onChange={(e) => {
          const parsed = Number(e.target.value)
          if (Number.isFinite(parsed)) onChange(parsed)
        }}
      />
    </label>
  )
}

function hasTween(action: AnimationAction): action is AnimationAction & TweenOptions {
  return !['appear', 'disappear', 'wait', 'parallel', 'sequence'].includes(action.type)
}

export function PropertiesPanel({ editor }: { editor: Editor | null }) {
  const presentation = usePresentationStore((s) => s.presentation)
  const selectedSlideId = usePresentationStore((s) => s.selectedSlideId)
  const selectedStepId = usePresentationStore((s) => s.selectedStepId)
  const selectedActionIndex = usePresentationStore((s) => s.selectedActionIndex)
  const store = usePresentationStore()

  const selectedShapeIds = useValue(
    'selected shapes',
    () => (editor ? editor.getSelectedShapeIds().map((id) => id as string) : []),
    [editor]
  )

  const slide = sortedSlides(presentation).find((s) => s.id === selectedSlideId)
  const step = slide?.steps.find((s) => s.id === selectedStepId)
  const action =
    step && selectedActionIndex !== null ? step.actions[selectedActionIndex] : undefined

  const patchAction = (patch: Partial<AnimationAction>) => {
    if (!slide || !step || selectedActionIndex === null || !action) return
    store.updateAction(slide.id, step.id, selectedActionIndex, {
      ...action,
      ...patch,
    } as AnimationAction)
  }

  return (
    <div className="properties-panel" data-testid="properties-panel">
      <div className="panel-header">Properties</div>
      <div className="properties-body">
        {slide && (
          <section>
            <h4>Slide</h4>
            <NumberField
              label="Transition (ms)"
              value={slide.transitionMs ?? 500}
              step={100}
              onChange={(v) => store.setSlideTransition(slide.id, v)}
            />
            <label className="prop-field prop-notes">
              <span>Speaker notes</span>
              <textarea
                data-testid="slide-notes"
                value={slide.notes ?? ''}
                onChange={(e) => store.setSlideNotes(slide.id, e.target.value)}
                rows={3}
              />
            </label>
          </section>
        )}

        {slide && step && (
          <section>
            <h4>Step trigger</h4>
            <label className="prop-field">
              <span>Trigger</span>
              <select
                data-testid="trigger-type"
                value={step.trigger.type}
                onChange={(e) => {
                  const type = e.target.value as 'click' | 'timer'
                  store.updateStepTrigger(
                    slide.id,
                    step.id,
                    type === 'click' ? { type } : { type, delayMs: 1000 }
                  )
                }}
              >
                <option value="click">On click</option>
                <option value="timer">After delay</option>
              </select>
            </label>
            {step.trigger.type === 'timer' && (
              <NumberField
                label="Delay (ms)"
                value={step.trigger.delayMs}
                step={100}
                onChange={(v) =>
                  store.updateStepTrigger(slide.id, step.id, { type: 'timer', delayMs: v })
                }
              />
            )}
          </section>
        )}

        {slide && step && action && (
          <section>
            <h4>Action — {action.type}</h4>

            {'targetShapeIds' in action && (
              <div className="prop-field">
                <span>Targets: {action.targetShapeIds.length} shape(s)</span>
                <button
                  className="small"
                  disabled={selectedShapeIds.length === 0}
                  title="Replace targets with the shapes selected on the canvas"
                  onClick={() => patchAction({ targetShapeIds: selectedShapeIds })}
                >
                  Set from selection
                </button>
              </div>
            )}

            {hasTween(action) && (
              <>
                <NumberField
                  label="Duration (ms)"
                  value={action.durationMs ?? 500}
                  step={100}
                  onChange={(v) => patchAction({ durationMs: v })}
                />
                <NumberField
                  label="Delay (ms)"
                  value={action.delayMs ?? 0}
                  step={100}
                  onChange={(v) => patchAction({ delayMs: v })}
                />
                <label className="prop-field">
                  <span>Easing</span>
                  <select
                    value={action.easing ?? 'ease-in-out'}
                    onChange={(e) => patchAction({ easing: e.target.value as EasingName })}
                  >
                    {EASINGS.map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </select>
                </label>
              </>
            )}

            {action.type === 'wait' && (
              <NumberField
                label="Duration (ms)"
                value={action.durationMs}
                step={100}
                onChange={(v) => patchAction({ durationMs: v })}
              />
            )}

            {action.type === 'move' && (
              <>
                <NumberField
                  label="Δx"
                  value={action.dx}
                  onChange={(v) => patchAction({ dx: v })}
                />
                <NumberField
                  label="Δy"
                  value={action.dy}
                  onChange={(v) => patchAction({ dy: v })}
                />
              </>
            )}

            {action.type === 'scale' && (
              <NumberField
                label="Scale ×"
                value={action.scale}
                step={0.1}
                onChange={(v) => v > 0 && patchAction({ scale: v })}
              />
            )}

            {action.type === 'rotate' && (
              <NumberField
                label="Degrees"
                value={action.degrees}
                step={15}
                onChange={(v) => patchAction({ degrees: v })}
              />
            )}

            {action.type === 'highlight' && (
              <label className="prop-field">
                <span>Color</span>
                <select
                  value={action.color ?? 'red'}
                  onChange={(e) => patchAction({ color: e.target.value as HighlightColor })}
                >
                  {HIGHLIGHT_COLORS.map((color) => (
                    <option key={color} value={color}>
                      {color}
                    </option>
                  ))}
                </select>
              </label>
            )}

            {action.type === 'camera' && (
              <div className="prop-field">
                <span>
                  x {action.camera.x?.toFixed(0) ?? '·'}, y {action.camera.y?.toFixed(0) ?? '·'},
                  zoom {action.camera.zoom?.toFixed(2) ?? '·'}
                </span>
                <button
                  className="small"
                  disabled={!editor}
                  onClick={() => editor && patchAction({ camera: getCameraState(editor) })}
                >
                  Use current view
                </button>
              </div>
            )}
          </section>
        )}

        {!slide && <div className="empty-hint">Select a slide to edit its properties.</div>}
      </div>
    </div>
  )
}
