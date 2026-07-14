import {
  createSlide,
  createStep,
  sortedSlides,
  sortedSteps,
  type AnimationAction,
  type AnimationStep,
  type CameraState,
  type Presentation,
  type SlideDefinition,
  type StepTrigger,
} from '../schemas/presentation'
import { newId } from '../utils/id'

/**
 * Pure presentation-document operations. The Zustand store delegates here so
 * ordering/duplication logic is unit-testable without React or tldraw.
 * All functions return a new Presentation; inputs are never mutated.
 */

/** Rewrite slide orders to be contiguous (0..n-1) following current sort order. */
export function normalizeOrders(presentation: Presentation): Presentation {
  const slides = sortedSlides(presentation).map((slide, index) => ({
    ...slide,
    order: index,
    steps: sortedSteps(slide).map((step, stepIndex) => ({ ...step, order: stepIndex })),
  }))
  return { ...presentation, slides }
}

export function addSlideFromCamera(
  presentation: Presentation,
  camera: CameraState,
  name?: string
): { presentation: Presentation; slide: SlideDefinition } {
  const slide = createSlide(camera, presentation.slides.length, name)
  return {
    presentation: normalizeOrders({
      ...presentation,
      slides: [...presentation.slides, slide],
    }),
    slide,
  }
}

export function updateSlide(
  presentation: Presentation,
  slideId: string,
  patch: Partial<Omit<SlideDefinition, 'id' | 'steps'>>
): Presentation {
  return {
    ...presentation,
    slides: presentation.slides.map((slide) =>
      slide.id === slideId ? { ...slide, ...patch } : slide
    ),
  }
}

export function deleteSlide(presentation: Presentation, slideId: string): Presentation {
  return normalizeOrders({
    ...presentation,
    slides: presentation.slides.filter((slide) => slide.id !== slideId),
  })
}

/** Move a slide up (-1) or down (+1) in play order. */
export function moveSlide(
  presentation: Presentation,
  slideId: string,
  delta: number
): Presentation {
  const slides = sortedSlides(presentation)
  const from = slides.findIndex((slide) => slide.id === slideId)
  if (from < 0) return presentation
  const to = Math.max(0, Math.min(slides.length - 1, from + delta))
  if (to === from) return presentation
  const [moved] = slides.splice(from, 1)
  slides.splice(to, 0, moved!)
  // Stamp orders from the new array positions before normalizing — otherwise
  // the stale `order` fields would re-sort the slides back.
  return normalizeOrders({
    ...presentation,
    slides: slides.map((slide, index) => ({ ...slide, order: index })),
  })
}

/** Deep-copy a slide with fresh slide/step ids, inserted right after the original. */
export function duplicateSlide(
  presentation: Presentation,
  slideId: string
): { presentation: Presentation; slide: SlideDefinition | null } {
  const slides = sortedSlides(presentation)
  const index = slides.findIndex((slide) => slide.id === slideId)
  const original = slides[index]
  if (!original) return { presentation, slide: null }
  const copy: SlideDefinition = {
    ...structuredClone(original),
    id: newId('slide'),
    name: `${original.name} (copy)`,
    steps: original.steps.map((step) => ({ ...structuredClone(step), id: newId('step') })),
  }
  slides.splice(index + 1, 0, copy)
  return {
    presentation: normalizeOrders({
      ...presentation,
      slides: slides.map((slide, i) => ({ ...slide, order: i })),
    }),
    slide: copy,
  }
}

function mapSlide(
  presentation: Presentation,
  slideId: string,
  fn: (slide: SlideDefinition) => SlideDefinition
): Presentation {
  return {
    ...presentation,
    slides: presentation.slides.map((slide) => (slide.id === slideId ? fn(slide) : slide)),
  }
}

export function addStep(
  presentation: Presentation,
  slideId: string,
  trigger: StepTrigger = { type: 'click' }
): { presentation: Presentation; step: AnimationStep | null } {
  let step: AnimationStep | null = null
  const next = mapSlide(presentation, slideId, (slide) => {
    step = createStep(slide.steps.length, trigger)
    return { ...slide, steps: [...slide.steps, step] }
  })
  return { presentation: normalizeOrders(next), step }
}

export function deleteStep(
  presentation: Presentation,
  slideId: string,
  stepId: string
): Presentation {
  return normalizeOrders(
    mapSlide(presentation, slideId, (slide) => ({
      ...slide,
      steps: slide.steps.filter((step) => step.id !== stepId),
    }))
  )
}

/** Move a step up (-1) or down (+1) in play order. */
export function moveStep(
  presentation: Presentation,
  slideId: string,
  stepId: string,
  delta: number
): Presentation {
  return normalizeOrders(
    mapSlide(presentation, slideId, (slide) => {
      const steps = sortedSteps(slide)
      const from = steps.findIndex((step) => step.id === stepId)
      if (from < 0) return slide
      const to = Math.max(0, Math.min(steps.length - 1, from + delta))
      if (to === from) return slide
      const [moved] = steps.splice(from, 1)
      steps.splice(to, 0, moved!)
      return { ...slide, steps: steps.map((step, index) => ({ ...step, order: index })) }
    })
  )
}

export function updateStepTrigger(
  presentation: Presentation,
  slideId: string,
  stepId: string,
  trigger: StepTrigger
): Presentation {
  return mapSlide(presentation, slideId, (slide) => ({
    ...slide,
    steps: slide.steps.map((step) => (step.id === stepId ? { ...step, trigger } : step)),
  }))
}

export function addActionToStep(
  presentation: Presentation,
  slideId: string,
  stepId: string,
  action: AnimationAction
): Presentation {
  return mapSlide(presentation, slideId, (slide) => ({
    ...slide,
    steps: slide.steps.map((step) =>
      step.id === stepId ? { ...step, actions: [...step.actions, action] } : step
    ),
  }))
}

export function updateAction(
  presentation: Presentation,
  slideId: string,
  stepId: string,
  actionIndex: number,
  action: AnimationAction
): Presentation {
  return mapSlide(presentation, slideId, (slide) => ({
    ...slide,
    steps: slide.steps.map((step) =>
      step.id === stepId
        ? { ...step, actions: step.actions.map((a, i) => (i === actionIndex ? action : a)) }
        : step
    ),
  }))
}

export function deleteAction(
  presentation: Presentation,
  slideId: string,
  stepId: string,
  actionIndex: number
): Presentation {
  return mapSlide(presentation, slideId, (slide) => ({
    ...slide,
    steps: slide.steps.map((step) =>
      step.id === stepId
        ? { ...step, actions: step.actions.filter((_, i) => i !== actionIndex) }
        : step
    ),
  }))
}
