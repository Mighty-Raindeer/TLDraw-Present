import type { AnimationAction } from '../schemas/presentation'

/** Short human-readable label for an action, used in the step panel. */
export function describeAction(action: AnimationAction): string {
  switch (action.type) {
    case 'appear':
      return `Appear (${action.targetShapeIds.length})`
    case 'disappear':
      return `Disappear (${action.targetShapeIds.length})`
    case 'fadeIn':
      return `Fade in (${action.targetShapeIds.length})`
    case 'fadeOut':
      return `Fade out (${action.targetShapeIds.length})`
    case 'move':
      return `Move (${action.targetShapeIds.length}) by ${action.dx},${action.dy}`
    case 'scale':
      return `Scale (${action.targetShapeIds.length}) ×${action.scale}`
    case 'rotate':
      return `Rotate (${action.targetShapeIds.length}) ${action.degrees}°`
    case 'highlight':
      return `Highlight (${action.targetShapeIds.length})${action.color ? ` ${action.color}` : ''}`
    case 'camera':
      return `Camera → zoom ${action.camera.zoom?.toFixed(2) ?? '·'}`
    case 'wait':
      return `Wait ${action.durationMs}ms`
    case 'parallel':
      return `Parallel group (${action.actions.length})`
    case 'sequence':
      return `Sequence group (${action.actions.length})`
  }
}
