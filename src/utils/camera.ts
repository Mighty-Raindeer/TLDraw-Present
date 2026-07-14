import type { Editor } from 'tldraw'
import type { CameraState } from '../schemas/presentation'

interface Box {
  x: number
  y: number
  w: number
  h: number
}

/**
 * Compute the camera that centers `bounds` in the current viewport with a
 * little padding — the same framing `zoomToBounds` would produce, but as a
 * serializable value.
 */
export function cameraForBounds(editor: Editor, bounds: Box, padding = 0.9): CameraState {
  const viewport = editor.getViewportScreenBounds()
  const zoom = Math.min(viewport.w / bounds.w, viewport.h / bounds.h) * padding
  return {
    x: (viewport.w / zoom - bounds.w) / 2 - bounds.x,
    y: (viewport.h / zoom - bounds.h) / 2 - bounds.y,
    zoom,
  }
}

export function getCameraState(editor: Editor): CameraState {
  const camera = editor.getCamera()
  return { x: camera.x, y: camera.y, zoom: camera.z }
}

export function applyCameraState(editor: Editor, camera: CameraState, animate = true): void {
  editor.setCamera(
    { x: camera.x, y: camera.y, z: camera.zoom },
    animate ? { animation: { duration: 300 } } : undefined
  )
}
