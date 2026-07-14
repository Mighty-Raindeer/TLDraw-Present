import type { Editor, JsonObject, TLShapeId, TLShapePartial } from 'tldraw'
import type { CameraState } from '../schemas/presentation'
import type { EngineShapePartial, EngineShapeState, PresentationEditorPort } from './editorPort'

/**
 * Adapts a real tldraw {@link Editor} to the engine's port interface.
 *
 * Every mutation runs inside `editor.run(..., { history: 'ignore' })` so
 * playback never appears in the user's undo stack.
 */
export class TldrawEditorPort implements PresentationEditorPort {
  constructor(private editor: Editor) {}

  shapeExists(id: string): boolean {
    return this.editor.getShape(id as TLShapeId) !== undefined
  }

  getShapeState(id: string): EngineShapeState | undefined {
    const shape = this.editor.getShape(id as TLShapeId)
    if (!shape) return undefined
    return {
      x: shape.x,
      y: shape.y,
      rotation: shape.rotation,
      opacity: shape.opacity,
      props: structuredClone(shape.props) as Record<string, unknown>,
      meta: structuredClone(shape.meta) as Record<string, unknown>,
    }
  }

  updateShapes(partials: EngineShapePartial[]): void {
    const tlPartials: TLShapePartial[] = []
    for (const partial of partials) {
      const shape = this.editor.getShape(partial.id as TLShapeId)
      if (!shape) continue
      tlPartials.push({
        id: shape.id,
        type: shape.type,
        ...(partial.x !== undefined && { x: partial.x }),
        ...(partial.y !== undefined && { y: partial.y }),
        ...(partial.rotation !== undefined && { rotation: partial.rotation }),
        ...(partial.opacity !== undefined && { opacity: partial.opacity }),
        ...(partial.props !== undefined && { props: partial.props }),
        ...(partial.meta !== undefined && { meta: partial.meta as JsonObject }),
      })
    }
    if (!tlPartials.length) return
    this.editor.run(() => this.editor.updateShapes(tlPartials), { history: 'ignore' })
  }

  resizeShapeBy(id: string, scaleX: number, scaleY: number): void {
    const shapeId = id as TLShapeId
    const bounds = this.editor.getShapePageBounds(shapeId)
    if (!bounds) return
    this.editor.run(
      () => {
        this.editor.resizeShape(shapeId, { x: scaleX, y: scaleY }, { scaleOrigin: bounds.center })
      },
      { history: 'ignore' }
    )
  }

  rotateShapesBy(ids: string[], deltaRadians: number): void {
    const shapeIds = ids
      .map((id) => id as TLShapeId)
      .filter((id) => this.editor.getShape(id) !== undefined)
    if (!shapeIds.length) return
    this.editor.run(() => this.editor.rotateShapesBy(shapeIds, deltaRadians), {
      history: 'ignore',
    })
  }

  getCamera(): CameraState {
    const camera = this.editor.getCamera()
    return { x: camera.x, y: camera.y, zoom: camera.z }
  }

  setCamera(camera: CameraState): void {
    this.editor.setCamera({ x: camera.x, y: camera.y, z: camera.zoom }, { immediate: true })
  }
}
