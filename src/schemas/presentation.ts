import { newId } from '../utils/id'

/**
 * Serializable presentation data model.
 *
 * This is the format AI agents or other tools can generate directly: stable ids,
 * explicit discriminated-union actions, and a version field for migrations.
 */
export const PRESENTATION_FORMAT_VERSION = 1

export interface CameraState {
  x: number
  y: number
  zoom: number
}

export type EasingName =
  | 'linear'
  | 'ease-in'
  | 'ease-out'
  | 'ease-in-out'
  | 'ease-in-cubic'
  | 'ease-out-cubic'
  | 'ease-in-out-cubic'

export interface TweenOptions {
  durationMs?: number
  delayMs?: number
  easing?: EasingName
}

/** Subset of tldraw's default color style values, used by the highlight action. */
export type HighlightColor =
  | 'red'
  | 'light-red'
  | 'blue'
  | 'light-blue'
  | 'green'
  | 'light-green'
  | 'orange'
  | 'yellow'
  | 'violet'
  | 'light-violet'
  | 'black'
  | 'grey'
  | 'white'

export interface AppearAction {
  type: 'appear'
  targetShapeIds: string[]
}
export interface DisappearAction {
  type: 'disappear'
  targetShapeIds: string[]
}
export interface FadeInAction extends TweenOptions {
  type: 'fadeIn'
  targetShapeIds: string[]
}
export interface FadeOutAction extends TweenOptions {
  type: 'fadeOut'
  targetShapeIds: string[]
}
export interface MoveAction extends TweenOptions {
  type: 'move'
  targetShapeIds: string[]
  /** Page-space offset relative to the shape's position when the action runs. */
  dx: number
  dy: number
}
export interface ScaleAction extends TweenOptions {
  type: 'scale'
  targetShapeIds: string[]
  /** Relative scale factor (1 = no change), applied around each shape's center. */
  scale: number
}
export interface RotateAction extends TweenOptions {
  type: 'rotate'
  targetShapeIds: string[]
  /** Relative rotation in degrees, applied around the targets' combined center. */
  degrees: number
}
export interface HighlightAction extends TweenOptions {
  type: 'highlight'
  targetShapeIds: string[]
  /** Sets the tldraw color style for the slide's duration; reverted on reset. */
  color?: HighlightColor
}
export interface CameraAction extends TweenOptions {
  type: 'camera'
  /** Absolute camera target; omitted fields keep their current value (pan = x/y only, zoom = zoom only). */
  camera: Partial<CameraState>
}
export interface WaitAction {
  type: 'wait'
  durationMs: number
}
export interface ParallelAction {
  type: 'parallel'
  actions: AnimationAction[]
}
export interface SequenceAction {
  type: 'sequence'
  actions: AnimationAction[]
}

export type AnimationAction =
  | AppearAction
  | DisappearAction
  | FadeInAction
  | FadeOutAction
  | MoveAction
  | ScaleAction
  | RotateAction
  | HighlightAction
  | CameraAction
  | WaitAction
  | ParallelAction
  | SequenceAction

export type AnimationActionType = AnimationAction['type']

export interface ClickTrigger {
  type: 'click'
}
export interface TimerTrigger {
  type: 'timer'
  /** Delay after the previous step finishes (or after slide entry for the first step). */
  delayMs: number
}
export type StepTrigger = ClickTrigger | TimerTrigger

export interface AnimationStep {
  id: string
  order: number
  trigger: StepTrigger
  /** Actions run sequentially; use a `parallel` action to run several at once. */
  actions: AnimationAction[]
}

export interface SlideDefinition {
  id: string
  name: string
  order: number
  camera: CameraState
  steps: AnimationStep[]
  notes?: string
  /** Camera transition duration when entering this slide. */
  transitionMs?: number
}

export interface Presentation {
  id: string
  title: string
  version: number
  slides: SlideDefinition[]
}

export function createEmptyPresentation(title = 'Untitled presentation'): Presentation {
  return { id: newId('presentation'), title, version: PRESENTATION_FORMAT_VERSION, slides: [] }
}

export function createSlide(camera: CameraState, order: number, name?: string): SlideDefinition {
  return {
    id: newId('slide'),
    name: name ?? `Slide ${order + 1}`,
    order,
    camera,
    steps: [],
  }
}

export function createStep(order: number, trigger: StepTrigger = { type: 'click' }): AnimationStep {
  return { id: newId('step'), order, trigger, actions: [] }
}

/** Slides in play order. Array position is normalized from the `order` field. */
export function sortedSlides(presentation: Presentation): SlideDefinition[] {
  return [...presentation.slides].sort((a, b) => a.order - b.order)
}

/** Steps in play order. */
export function sortedSteps(slide: SlideDefinition): AnimationStep[] {
  return [...slide.steps].sort((a, b) => a.order - b.order)
}

/** All shape ids referenced anywhere in an action tree. */
export function collectActionTargets(
  actions: AnimationAction[],
  into = new Set<string>()
): Set<string> {
  for (const action of actions) {
    if (action.type === 'parallel' || action.type === 'sequence') {
      collectActionTargets(action.actions, into)
    } else if (action.type !== 'wait' && action.type !== 'camera') {
      for (const id of action.targetShapeIds) into.add(id)
    }
  }
  return into
}

/** All shape ids referenced by a slide's steps. */
export function collectSlideTargets(slide: SlideDefinition): Set<string> {
  const into = new Set<string>()
  for (const step of sortedSteps(slide)) collectActionTargets(step.actions, into)
  return into
}

/**
 * Shape ids that must start the slide hidden: those whose first
 * visibility-affecting action (in play order) reveals them.
 */
export function collectInitiallyHiddenTargets(slide: SlideDefinition): Set<string> {
  const firstSeen = new Map<string, boolean>() // id -> starts hidden
  const visit = (actions: AnimationAction[]) => {
    for (const action of actions) {
      if (action.type === 'parallel' || action.type === 'sequence') {
        visit(action.actions)
      } else if (action.type === 'appear' || action.type === 'fadeIn') {
        for (const id of action.targetShapeIds) if (!firstSeen.has(id)) firstSeen.set(id, true)
      } else if (action.type === 'disappear' || action.type === 'fadeOut') {
        for (const id of action.targetShapeIds) if (!firstSeen.has(id)) firstSeen.set(id, false)
      }
    }
  }
  for (const step of sortedSteps(slide)) visit(step.actions)
  const hidden = new Set<string>()
  for (const [id, startsHidden] of firstSeen) if (startsHidden) hidden.add(id)
  return hidden
}

export const DEFAULT_ACTION_DURATION_MS: Partial<Record<AnimationActionType, number>> = {
  fadeIn: 500,
  fadeOut: 500,
  move: 500,
  scale: 500,
  rotate: 500,
  highlight: 600,
  camera: 800,
}

export function getActionDurationMs(action: AnimationAction): number {
  if (action.type === 'wait') return action.durationMs
  if ('durationMs' in action && typeof action.durationMs === 'number') return action.durationMs
  return DEFAULT_ACTION_DURATION_MS[action.type] ?? 0
}

export const DEFAULT_SLIDE_TRANSITION_MS = 500
