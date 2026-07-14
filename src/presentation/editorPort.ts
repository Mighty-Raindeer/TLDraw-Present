import type { CameraState } from '../schemas/presentation'

/** The animatable state of a shape, as seen by the presentation engine. */
export interface EngineShapeState {
  x: number
  y: number
  rotation: number
  opacity: number
  props: Record<string, unknown>
  meta: Record<string, unknown>
}

export interface EngineShapePartial {
  id: string
  x?: number
  y?: number
  rotation?: number
  opacity?: number
  /** Shallow-merged into the shape's props. */
  props?: Record<string, unknown>
  /** Shallow-merged into the shape's meta. */
  meta?: Record<string, unknown>
}

/**
 * The engine's view of the canvas. `TldrawEditorPort` adapts a real tldraw
 * Editor; unit tests use an in-memory mock. All mutations must bypass undo
 * history so playback never corrupts the user's document.
 */
export interface PresentationEditorPort {
  shapeExists(id: string): boolean
  getShapeState(id: string): EngineShapeState | undefined
  updateShapes(partials: EngineShapePartial[]): void
  /** Resize by a relative factor around the shape's page-bounds center. */
  resizeShapeBy(id: string, scaleX: number, scaleY: number): void
  /** Rotate shapes by a relative angle (radians) around their combined center. */
  rotateShapesBy(ids: string[], deltaRadians: number): void
  getCamera(): CameraState
  setCamera(camera: CameraState): void
}
