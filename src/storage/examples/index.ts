import type { Editor } from 'tldraw'
import type { Presentation } from '../../schemas/presentation'
import { launchExample } from './launch'
import { showcaseExample } from './showcase'
import type { ExampleDefinition } from './types'
import { welcomeExample } from './welcome'

export type { ExampleDefinition } from './types'

export const EXAMPLES: ExampleDefinition[] = [welcomeExample, showcaseExample, launchExample]

export const DEFAULT_EXAMPLE_ID = welcomeExample.id

/**
 * Replace the current page contents with an example's shapes and return its
 * presentation definition. Returns null for unknown ids.
 */
export function loadExampleById(editor: Editor, id: string): Presentation | null {
  const example = EXAMPLES.find((candidate) => candidate.id === id)
  if (!example) return null
  const existing = [...editor.getCurrentPageShapeIds()]
  if (existing.length) editor.deleteShapes(existing)
  return example.create(editor)
}
