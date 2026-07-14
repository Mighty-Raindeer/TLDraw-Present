import { useMemo, useState } from 'react'
import { useValue, type Editor } from 'tldraw'
import { Animator } from '../animations/animator'
import { StepPreviewer } from '../presentation/stepPreviewer'
import { TldrawEditorPort } from '../presentation/tldrawPort'
import {
  sortedSlides,
  sortedSteps,
  type AnimationAction,
  type AnimationActionType,
} from '../schemas/presentation'
import { usePresentationStore } from '../state/presentationStore'
import { getCameraState } from '../utils/camera'
import { describeAction } from '../utils/describeAction'

const ADDABLE_ACTIONS: { type: AnimationActionType; label: string; needsTargets: boolean }[] = [
  { type: 'fadeIn', label: 'Fade in', needsTargets: true },
  { type: 'fadeOut', label: 'Fade out', needsTargets: true },
  { type: 'appear', label: 'Appear', needsTargets: true },
  { type: 'disappear', label: 'Disappear', needsTargets: true },
  { type: 'move', label: 'Move', needsTargets: true },
  { type: 'scale', label: 'Scale', needsTargets: true },
  { type: 'rotate', label: 'Rotate', needsTargets: true },
  { type: 'highlight', label: 'Highlight', needsTargets: true },
  { type: 'camera', label: 'Camera (current view)', needsTargets: false },
  { type: 'wait', label: 'Wait', needsTargets: false },
]

function buildAction(
  type: AnimationActionType,
  targetShapeIds: string[],
  editor: Editor
): AnimationAction | null {
  switch (type) {
    case 'appear':
      return { type, targetShapeIds }
    case 'disappear':
      return { type, targetShapeIds }
    case 'fadeIn':
      return { type, targetShapeIds, durationMs: 500, easing: 'ease-out' }
    case 'fadeOut':
      return { type, targetShapeIds, durationMs: 500, easing: 'ease-in' }
    case 'move':
      return { type, targetShapeIds, dx: 200, dy: 0, durationMs: 500, easing: 'ease-in-out' }
    case 'scale':
      return { type, targetShapeIds, scale: 1.5, durationMs: 500, easing: 'ease-in-out' }
    case 'rotate':
      return { type, targetShapeIds, degrees: 90, durationMs: 500, easing: 'ease-in-out' }
    case 'highlight':
      return { type, targetShapeIds, color: 'red', durationMs: 600 }
    case 'camera':
      return { type, camera: getCameraState(editor), durationMs: 800, easing: 'ease-in-out-cubic' }
    case 'wait':
      return { type, durationMs: 1000 }
    default:
      return null
  }
}

export function StepPanel({ editor }: { editor: Editor | null }) {
  const presentation = usePresentationStore((s) => s.presentation)
  const selectedSlideId = usePresentationStore((s) => s.selectedSlideId)
  const selectedStepId = usePresentationStore((s) => s.selectedStepId)
  const selectedActionIndex = usePresentationStore((s) => s.selectedActionIndex)
  const store = usePresentationStore()
  const [newActionType, setNewActionType] = useState<AnimationActionType>('fadeIn')

  const previewer = useMemo(
    () => (editor ? new StepPreviewer(new TldrawEditorPort(editor), new Animator()) : null),
    [editor]
  )

  const selectedShapeIds = useValue(
    'selected shapes',
    () => (editor ? editor.getSelectedShapeIds().map((id) => id as string) : []),
    [editor]
  )

  const slide = sortedSlides(presentation).find((s) => s.id === selectedSlideId)

  if (!slide) {
    return (
      <div className="step-panel">
        <div className="panel-header">Animation steps</div>
        <div className="empty-hint">Select a slide to edit its animation steps.</div>
      </div>
    )
  }

  const steps = sortedSteps(slide)
  const addTargetInfo = ADDABLE_ACTIONS.find((a) => a.type === newActionType)
  const needsTargets = addTargetInfo?.needsTargets ?? false
  const canAdd = editor && (!needsTargets || selectedShapeIds.length > 0)

  const addAction = () => {
    if (!editor) return
    const action = buildAction(newActionType, selectedShapeIds, editor)
    if (!action) return
    let stepId = selectedStepId
    if (!stepId || !steps.some((s) => s.id === stepId)) {
      stepId = store.addStep(slide.id)
    }
    if (stepId) store.addActionToStep(slide.id, stepId, action)
  }

  return (
    <div className="step-panel" data-testid="step-panel">
      <div className="panel-header">
        Steps — {slide.name}
        <button
          className="small"
          data-testid="add-step"
          title="Add a click-triggered step"
          onClick={() => store.addStep(slide.id)}
        >
          + Step
        </button>
      </div>

      <div className="step-list">
        {steps.map((step, stepIndex) => (
          <div
            key={step.id}
            className={`step-item ${step.id === selectedStepId ? 'selected' : ''}`}
            data-testid="step-item"
            onClick={() => store.selectStep(step.id)}
          >
            <div className="step-item-header">
              <span className="step-badge">
                {stepIndex + 1}.{' '}
                {step.trigger.type === 'click' ? 'Click' : `Timer ${step.trigger.delayMs}ms`}
              </span>
              <span className="step-item-actions" onClick={(e) => e.stopPropagation()}>
                <button
                  title="Preview this step"
                  data-testid="preview-step"
                  onClick={() => previewer && void previewer.previewStep(slide, step)}
                >
                  ▶
                </button>
                <button title="Move up" onClick={() => store.moveStep(slide.id, step.id, -1)}>
                  ↑
                </button>
                <button title="Move down" onClick={() => store.moveStep(slide.id, step.id, 1)}>
                  ↓
                </button>
                <button
                  title="Delete step"
                  data-testid="delete-step"
                  onClick={() => store.deleteStep(slide.id, step.id)}
                >
                  ✕
                </button>
              </span>
            </div>
            <ul className="action-list">
              {step.actions.map((action, actionIndex) => (
                <li
                  key={actionIndex}
                  className={`action-item ${
                    step.id === selectedStepId && actionIndex === selectedActionIndex
                      ? 'selected'
                      : ''
                  }`}
                  onClick={(e) => {
                    e.stopPropagation()
                    store.selectAction(step.id, actionIndex)
                  }}
                >
                  {describeAction(action)}
                  <button
                    className="tiny"
                    title="Remove action"
                    onClick={(e) => {
                      e.stopPropagation()
                      store.deleteAction(slide.id, step.id, actionIndex)
                    }}
                  >
                    ✕
                  </button>
                </li>
              ))}
              {step.actions.length === 0 && <li className="empty-hint">No actions</li>}
            </ul>
            {step.actions.length > 1 && (
              <button
                className="tiny wrap-parallel"
                title="Make all actions in this step run at the same time"
                onClick={(e) => {
                  e.stopPropagation()
                  const wrapped: AnimationAction = { type: 'parallel', actions: step.actions }
                  // Replace all actions with one parallel group.
                  for (let i = step.actions.length - 1; i >= 0; i--) {
                    store.deleteAction(slide.id, step.id, i)
                  }
                  store.addActionToStep(slide.id, step.id, wrapped)
                }}
              >
                ⇉ Run together
              </button>
            )}
          </div>
        ))}
        {steps.length === 0 && <div className="empty-hint">No steps yet.</div>}
      </div>

      <div className="panel-footer add-action-row">
        <select
          data-testid="new-action-type"
          value={newActionType}
          onChange={(e) => setNewActionType(e.target.value as AnimationActionType)}
        >
          {ADDABLE_ACTIONS.map((a) => (
            <option key={a.type} value={a.type}>
              {a.label}
            </option>
          ))}
        </select>
        <button
          data-testid="add-action"
          disabled={!canAdd}
          title={
            needsTargets && selectedShapeIds.length === 0
              ? 'Select shapes on the canvas first'
              : 'Add to the selected step (or a new step)'
          }
          onClick={addAction}
        >
          + Action{needsTargets ? ` (${selectedShapeIds.length} shapes)` : ''}
        </button>
      </div>
    </div>
  )
}
