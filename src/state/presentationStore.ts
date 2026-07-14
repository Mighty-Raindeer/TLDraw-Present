import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import {
  createEmptyPresentation,
  type AnimationAction,
  type CameraState,
  type Presentation,
  type StepTrigger,
} from '../schemas/presentation'
import * as ops from './operations'

export interface AppSettings {
  /** Whether a mouse click advances the presentation. */
  clickToAdvance: boolean
  /** Whether the presentation overlay blocks pointer events from reaching shapes. */
  blockCanvasInteraction: boolean
}

interface PresentationStoreState {
  presentation: Presentation
  settings: AppSettings
  selectedSlideId: string | null
  selectedStepId: string | null
  selectedActionIndex: number | null

  setPresentation(presentation: Presentation): void
  setTitle(title: string): void
  setSettings(patch: Partial<AppSettings>): void
  selectSlide(slideId: string | null): void
  selectStep(stepId: string | null): void
  selectAction(stepId: string, actionIndex: number | null): void

  addSlideFromCamera(camera: CameraState, name?: string): string
  updateSlideCamera(slideId: string, camera: CameraState): void
  renameSlide(slideId: string, name: string): void
  setSlideNotes(slideId: string, notes: string): void
  setSlideTransition(slideId: string, transitionMs: number | undefined): void
  deleteSlide(slideId: string): void
  moveSlide(slideId: string, delta: number): void
  duplicateSlide(slideId: string): void

  addStep(slideId: string, trigger?: StepTrigger): string | null
  deleteStep(slideId: string, stepId: string): void
  moveStep(slideId: string, stepId: string, delta: number): void
  updateStepTrigger(slideId: string, stepId: string, trigger: StepTrigger): void
  addActionToStep(slideId: string, stepId: string, action: AnimationAction): void
  updateAction(slideId: string, stepId: string, actionIndex: number, action: AnimationAction): void
  deleteAction(slideId: string, stepId: string, actionIndex: number): void
}

export const usePresentationStore = create<PresentationStoreState>()(
  persist(
    (set, get) => ({
      presentation: createEmptyPresentation(),
      settings: { clickToAdvance: true, blockCanvasInteraction: true },
      selectedSlideId: null,
      selectedStepId: null,
      selectedActionIndex: null,

      setPresentation: (presentation) =>
        set({
          presentation,
          selectedSlideId: null,
          selectedStepId: null,
          selectedActionIndex: null,
        }),
      setTitle: (title) => set({ presentation: { ...get().presentation, title } }),
      setSettings: (patch) => set({ settings: { ...get().settings, ...patch } }),
      selectSlide: (selectedSlideId) =>
        set({ selectedSlideId, selectedStepId: null, selectedActionIndex: null }),
      selectStep: (selectedStepId) => set({ selectedStepId, selectedActionIndex: null }),
      selectAction: (selectedStepId, selectedActionIndex) =>
        set({ selectedStepId, selectedActionIndex }),

      addSlideFromCamera: (camera, name) => {
        const { presentation, slide } = ops.addSlideFromCamera(get().presentation, camera, name)
        set({ presentation, selectedSlideId: slide.id, selectedStepId: null })
        return slide.id
      },
      updateSlideCamera: (slideId, camera) =>
        set({ presentation: ops.updateSlide(get().presentation, slideId, { camera }) }),
      renameSlide: (slideId, name) =>
        set({ presentation: ops.updateSlide(get().presentation, slideId, { name }) }),
      setSlideNotes: (slideId, notes) =>
        set({ presentation: ops.updateSlide(get().presentation, slideId, { notes }) }),
      setSlideTransition: (slideId, transitionMs) =>
        set({ presentation: ops.updateSlide(get().presentation, slideId, { transitionMs }) }),
      deleteSlide: (slideId) => {
        const state = get()
        set({
          presentation: ops.deleteSlide(state.presentation, slideId),
          selectedSlideId: state.selectedSlideId === slideId ? null : state.selectedSlideId,
          selectedStepId: state.selectedSlideId === slideId ? null : state.selectedStepId,
        })
      },
      moveSlide: (slideId, delta) =>
        set({ presentation: ops.moveSlide(get().presentation, slideId, delta) }),
      duplicateSlide: (slideId) => {
        const { presentation, slide } = ops.duplicateSlide(get().presentation, slideId)
        set({ presentation, ...(slide && { selectedSlideId: slide.id, selectedStepId: null }) })
      },

      addStep: (slideId, trigger) => {
        const { presentation, step } = ops.addStep(get().presentation, slideId, trigger)
        set({ presentation, ...(step && { selectedStepId: step.id }) })
        return step?.id ?? null
      },
      deleteStep: (slideId, stepId) => {
        const state = get()
        set({
          presentation: ops.deleteStep(state.presentation, slideId, stepId),
          selectedStepId: state.selectedStepId === stepId ? null : state.selectedStepId,
        })
      },
      moveStep: (slideId, stepId, delta) =>
        set({ presentation: ops.moveStep(get().presentation, slideId, stepId, delta) }),
      updateStepTrigger: (slideId, stepId, trigger) =>
        set({ presentation: ops.updateStepTrigger(get().presentation, slideId, stepId, trigger) }),
      addActionToStep: (slideId, stepId, action) =>
        set({ presentation: ops.addActionToStep(get().presentation, slideId, stepId, action) }),
      updateAction: (slideId, stepId, actionIndex, action) =>
        set({
          presentation: ops.updateAction(get().presentation, slideId, stepId, actionIndex, action),
        }),
      deleteAction: (slideId, stepId, actionIndex) =>
        set({ presentation: ops.deleteAction(get().presentation, slideId, stepId, actionIndex) }),
    }),
    {
      name: 'tldraw-present:presentation',
      partialize: (state) => ({
        presentation: state.presentation,
        settings: state.settings,
      }),
    }
  )
)
