import { describe, expect, it } from 'vitest'
import { ImportError, migrateExportedFile } from '../../src/schemas/migrations'
import {
  collectInitiallyHiddenTargets,
  PRESENTATION_FORMAT_VERSION,
  type Presentation,
  type SlideDefinition,
} from '../../src/schemas/presentation'
import { validatePresentation } from '../../src/schemas/validation'

const validPresentation: Presentation = {
  id: 'p1',
  title: 'Demo',
  version: 1,
  slides: [
    {
      id: 'slide-1',
      name: 'Intro',
      order: 0,
      camera: { x: 0, y: 0, zoom: 1 },
      notes: 'hello',
      steps: [
        {
          id: 'step-1',
          order: 0,
          trigger: { type: 'click' },
          actions: [
            { type: 'fadeIn', targetShapeIds: ['shape:a'], durationMs: 500, easing: 'ease-out' },
            {
              type: 'parallel',
              actions: [
                { type: 'move', targetShapeIds: ['shape:b'], dx: 10, dy: 0 },
                { type: 'wait', durationMs: 100 },
              ],
            },
          ],
        },
        {
          id: 'step-2',
          order: 1,
          trigger: { type: 'timer', delayMs: 1000 },
          actions: [{ type: 'camera', camera: { zoom: 2 } }],
        },
      ],
    },
  ],
}

describe('presentation validation', () => {
  it('accepts a valid presentation and round-trips through JSON', () => {
    const roundTripped = validatePresentation(JSON.parse(JSON.stringify(validPresentation)))
    expect(roundTripped).toEqual(validPresentation)
  })

  it('rejects unknown action types', () => {
    const bad = JSON.parse(JSON.stringify(validPresentation))
    bad.slides[0].steps[0].actions[0].type = 'explode'
    expect(() => validatePresentation(bad)).toThrow()
  })

  it('rejects invalid camera zoom', () => {
    const bad = JSON.parse(JSON.stringify(validPresentation))
    bad.slides[0].camera.zoom = 0
    expect(() => validatePresentation(bad)).toThrow()
  })

  it('rejects missing trigger delay on timer steps', () => {
    const bad = JSON.parse(JSON.stringify(validPresentation))
    delete bad.slides[0].steps[1].trigger.delayMs
    expect(() => validatePresentation(bad)).toThrow()
  })

  it('rejects duplicate slide and step ids', () => {
    const dupSlide = JSON.parse(JSON.stringify(validPresentation))
    dupSlide.slides.push(JSON.parse(JSON.stringify(dupSlide.slides[0])))
    expect(() => validatePresentation(dupSlide)).toThrow(/Duplicate slide id/)

    const dupStep = JSON.parse(JSON.stringify(validPresentation))
    dupStep.slides[0].steps[1].id = 'step-1'
    expect(() => validatePresentation(dupStep)).toThrow(/Duplicate step id/)
  })
})

describe('export file migration', () => {
  const validFile = {
    formatVersion: PRESENTATION_FORMAT_VERSION,
    presentation: validPresentation,
    document: { store: {}, schema: {} },
  }

  it('accepts a current-version file', () => {
    const file = migrateExportedFile(JSON.parse(JSON.stringify(validFile)))
    expect(file.presentation.title).toBe('Demo')
  })

  it('migrates a version-0 file (no formatVersion) to the current format', () => {
    const legacy = {
      presentation: { ...validPresentation, version: undefined },
    }
    const migrated = migrateExportedFile(JSON.parse(JSON.stringify(legacy)))
    expect(migrated.formatVersion).toBe(1)
    expect(migrated.presentation.version).toBe(1)
  })

  it('rejects files from a newer format version', () => {
    expect(() => migrateExportedFile({ ...validFile, formatVersion: 999 })).toThrow(ImportError)
    expect(() => migrateExportedFile({ ...validFile, formatVersion: 999 })).toThrow(/newer/)
  })

  it('rejects non-object and structurally invalid input', () => {
    expect(() => migrateExportedFile('nope')).toThrow(ImportError)
    expect(() => migrateExportedFile(null)).toThrow(ImportError)
    expect(() => migrateExportedFile({ formatVersion: 1, presentation: { bad: true } })).toThrow(
      ImportError
    )
  })
})

describe('initial-state derivation', () => {
  it('marks shapes hidden only when their first action reveals them', () => {
    const slide: SlideDefinition = {
      id: 's',
      name: 's',
      order: 0,
      camera: { x: 0, y: 0, zoom: 1 },
      steps: [
        {
          id: 'st1',
          order: 0,
          trigger: { type: 'click' },
          actions: [
            { type: 'fadeIn', targetShapeIds: ['appears-first'] },
            { type: 'fadeOut', targetShapeIds: ['disappears-first'] },
          ],
        },
        {
          id: 'st2',
          order: 1,
          trigger: { type: 'click' },
          actions: [
            {
              type: 'parallel',
              actions: [
                // Reappears later, but its FIRST action was fadeOut -> starts visible.
                { type: 'appear', targetShapeIds: ['disappears-first'] },
                { type: 'appear', targetShapeIds: ['nested-appear'] },
              ],
            },
          ],
        },
      ],
    }
    const hidden = collectInitiallyHiddenTargets(slide)
    expect(hidden).toEqual(new Set(['appears-first', 'nested-appear']))
  })
})
