import { z } from 'zod'
import type { AnimationAction, Presentation } from './presentation'

const cameraStateSchema = z.object({
  x: z.number().finite(),
  y: z.number().finite(),
  zoom: z.number().positive().finite(),
})

const easingSchema = z.enum([
  'linear',
  'ease-in',
  'ease-out',
  'ease-in-out',
  'ease-in-cubic',
  'ease-out-cubic',
  'ease-in-out-cubic',
])

const highlightColorSchema = z.enum([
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
])

const tweenFields = {
  durationMs: z.number().nonnegative().optional(),
  delayMs: z.number().nonnegative().optional(),
  easing: easingSchema.optional(),
}

const targetIds = z.array(z.string().min(1))

export const animationActionSchema: z.ZodType<AnimationAction> = z.lazy(() =>
  z.discriminatedUnion('type', [
    z.object({ type: z.literal('appear'), targetShapeIds: targetIds }),
    z.object({ type: z.literal('disappear'), targetShapeIds: targetIds }),
    z.object({ type: z.literal('fadeIn'), targetShapeIds: targetIds, ...tweenFields }),
    z.object({ type: z.literal('fadeOut'), targetShapeIds: targetIds, ...tweenFields }),
    z.object({
      type: z.literal('move'),
      targetShapeIds: targetIds,
      dx: z.number().finite(),
      dy: z.number().finite(),
      ...tweenFields,
    }),
    z.object({
      type: z.literal('scale'),
      targetShapeIds: targetIds,
      scale: z.number().positive().finite(),
      ...tweenFields,
    }),
    z.object({
      type: z.literal('rotate'),
      targetShapeIds: targetIds,
      degrees: z.number().finite(),
      ...tweenFields,
    }),
    z.object({
      type: z.literal('highlight'),
      targetShapeIds: targetIds,
      color: highlightColorSchema.optional(),
      ...tweenFields,
    }),
    z.object({
      type: z.literal('camera'),
      camera: cameraStateSchema.partial(),
      ...tweenFields,
    }),
    z.object({ type: z.literal('wait'), durationMs: z.number().nonnegative() }),
    z.object({ type: z.literal('parallel'), actions: z.array(animationActionSchema) }),
    z.object({ type: z.literal('sequence'), actions: z.array(animationActionSchema) }),
  ])
) as z.ZodType<AnimationAction>

const stepTriggerSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('click') }),
  z.object({ type: z.literal('timer'), delayMs: z.number().nonnegative() }),
])

const animationStepSchema = z.object({
  id: z.string().min(1),
  order: z.number().int(),
  trigger: stepTriggerSchema,
  actions: z.array(animationActionSchema),
})

const slideDefinitionSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  order: z.number().int(),
  camera: cameraStateSchema,
  steps: z.array(animationStepSchema),
  notes: z.string().optional(),
  transitionMs: z.number().nonnegative().optional(),
})

export const presentationSchema: z.ZodType<Presentation> = z
  .object({
    id: z.string().min(1),
    title: z.string(),
    version: z.number().int().positive(),
    slides: z.array(slideDefinitionSchema),
  })
  .superRefine((presentation, ctx) => {
    const slideIds = new Set<string>()
    for (const slide of presentation.slides) {
      if (slideIds.has(slide.id)) {
        ctx.addIssue({ code: 'custom', message: `Duplicate slide id: ${slide.id}` })
      }
      slideIds.add(slide.id)
      const stepIds = new Set<string>()
      for (const step of slide.steps) {
        if (stepIds.has(step.id)) {
          ctx.addIssue({ code: 'custom', message: `Duplicate step id: ${step.id}` })
        }
        stepIds.add(step.id)
      }
    }
  }) as z.ZodType<Presentation>

/** The on-disk export format: presentation data plus the tldraw document snapshot. */
export const exportedFileSchema = z.object({
  formatVersion: z.number().int().positive(),
  presentation: presentationSchema,
  /** tldraw store snapshot; validated structurally by tldraw itself on load. */
  document: z.unknown().optional(),
})

export type ExportedFile = z.infer<typeof exportedFileSchema>

export function validatePresentation(data: unknown): Presentation {
  return presentationSchema.parse(data)
}
