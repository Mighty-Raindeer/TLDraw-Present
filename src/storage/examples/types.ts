import type { Editor } from 'tldraw'
import type { Presentation } from '../../schemas/presentation'

export interface ExampleDefinition {
  id: string
  name: string
  description: string
  /** Create the example's shapes on the (already cleared) current page. */
  create(editor: Editor): Presentation
}
