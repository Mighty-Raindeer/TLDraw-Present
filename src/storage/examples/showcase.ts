import { createShapeId, type Editor } from 'tldraw'
import {
  PRESENTATION_FORMAT_VERSION,
  type Presentation,
  type SlideDefinition,
} from '../../schemas/presentation'
import { cameraForBounds } from '../../utils/camera'
import { geoShape, textShape } from './shapeHelpers'
import type { ExampleDefinition } from './types'

/**
 * "Animation showcase": one slide per animation family, exercising every
 * primitive the engine supports — fades/visibility, motion (move/scale/
 * rotate + sequence), timing (waits, staggered parallels, timers), and
 * camera moves.
 */

const ids = {
  h1: createShapeId('sc-h1'),
  fadeIn: createShapeId('sc-fade-in'),
  appear: createShapeId('sc-appear'),
  fadeOut: createShapeId('sc-fade-out'),
  disappear: createShapeId('sc-disappear'),

  h2: createShapeId('sc-h2'),
  mover: createShapeId('sc-mover'),
  scaler: createShapeId('sc-scaler'),
  rotator: createShapeId('sc-rotator'),
  combo: createShapeId('sc-combo'),

  h3: createShapeId('sc-h3'),
  dot1: createShapeId('sc-dot-1'),
  dot2: createShapeId('sc-dot-2'),
  dot3: createShapeId('sc-dot-3'),

  h4: createShapeId('sc-h4'),
  detailLeft: createShapeId('sc-detail-left'),
  detailRight: createShapeId('sc-detail-right'),
}

const REGION_1 = { x: 0, y: 0, w: 900, h: 620 }
const REGION_2 = { x: 1100, y: 0, w: 900, h: 620 }
const REGION_3 = { x: 2200, y: 0, w: 900, h: 620 }
const REGION_4 = { x: 3300, y: 0, w: 900, h: 620 }
const DETAIL_LEFT = { x: 3360, y: 360, w: 300, h: 220 }
const DETAIL_RIGHT = { x: 3900, y: 360, w: 300, h: 220 }

function createShapes(editor: Editor): void {
  editor.createShapes([
    // Slide 1: fades & visibility
    textShape(ids.h1, 250, 60, 'Fades & visibility', { size: 'xl', color: 'blue' }),
    geoShape(ids.fadeIn, 60, 200, { w: 180, h: 110, color: 'blue', label: 'Fade in' }),
    geoShape(ids.appear, 300, 200, { w: 180, h: 110, color: 'green', label: 'Appear' }),
    geoShape(ids.fadeOut, 540, 200, { w: 180, h: 110, color: 'orange', label: 'Fade out' }),
    geoShape(ids.disappear, 300, 380, { w: 180, h: 110, color: 'red', label: 'Disappear' }),

    // Slide 2: motion
    textShape(ids.h2, 1350, 60, 'Motion', { size: 'xl', color: 'violet' }),
    geoShape(ids.mover, 1160, 200, { w: 150, h: 90, color: 'blue', label: 'Move →' }),
    geoShape(ids.scaler, 1160, 380, {
      geo: 'ellipse',
      w: 130,
      h: 130,
      color: 'green',
      label: 'Scale',
    }),
    geoShape(ids.rotator, 1500, 380, {
      geo: 'diamond',
      w: 130,
      h: 130,
      color: 'orange',
      label: 'Rotate',
    }),
    geoShape(ids.combo, 1750, 200, {
      geo: 'star',
      w: 150,
      h: 150,
      color: 'yellow',
      label: 'All 3',
    }),

    // Slide 3: timing & groups
    textShape(ids.h3, 2450, 60, 'Timing & groups', { size: 'xl', color: 'green' }),
    geoShape(ids.dot1, 2320, 220, { geo: 'ellipse', w: 120, h: 120, color: 'red', label: '1' }),
    geoShape(ids.dot2, 2580, 220, { geo: 'ellipse', w: 120, h: 120, color: 'yellow', label: '2' }),
    geoShape(ids.dot3, 2840, 220, { geo: 'ellipse', w: 120, h: 120, color: 'green', label: '3' }),

    // Slide 4: camera
    textShape(ids.h4, 3550, 60, 'Camera moves', { size: 'xl', color: 'orange' }),
    geoShape(ids.detailLeft, DETAIL_LEFT.x + 40, DETAIL_LEFT.y + 40, {
      geo: 'hexagon',
      w: 220,
      h: 140,
      color: 'blue',
      label: 'Detail A',
    }),
    geoShape(ids.detailRight, DETAIL_RIGHT.x + 40, DETAIL_RIGHT.y + 40, {
      geo: 'cloud',
      w: 220,
      h: 140,
      color: 'violet',
      label: 'Detail B',
    }),
  ])
}

function buildPresentation(editor: Editor): Presentation {
  const slide1: SlideDefinition = {
    id: 'slide-showcase-1',
    name: 'Fades & visibility',
    order: 0,
    camera: cameraForBounds(editor, REGION_1),
    notes: 'Fade in, appear, fade out, disappear — one primitive per click.',
    steps: [
      {
        id: 'sc-step-1-1',
        order: 0,
        trigger: { type: 'click' },
        actions: [
          { type: 'fadeIn', targetShapeIds: [ids.fadeIn], durationMs: 600, easing: 'ease-out' },
        ],
      },
      {
        id: 'sc-step-1-2',
        order: 1,
        trigger: { type: 'click' },
        actions: [{ type: 'appear', targetShapeIds: [ids.appear] }],
      },
      {
        id: 'sc-step-1-3',
        order: 2,
        trigger: { type: 'click' },
        actions: [
          { type: 'fadeOut', targetShapeIds: [ids.fadeOut], durationMs: 600, easing: 'ease-in' },
        ],
      },
      {
        id: 'sc-step-1-4',
        order: 3,
        trigger: { type: 'click' },
        actions: [{ type: 'disappear', targetShapeIds: [ids.disappear] }],
      },
    ],
  }

  const slide2: SlideDefinition = {
    id: 'slide-showcase-2',
    name: 'Motion',
    order: 1,
    camera: cameraForBounds(editor, REGION_2),
    notes: 'Move, scale, rotate — then all three chained in a sequence group on the star.',
    steps: [
      {
        id: 'sc-step-2-1',
        order: 0,
        trigger: { type: 'click' },
        actions: [
          {
            type: 'move',
            targetShapeIds: [ids.mover],
            dx: 450,
            dy: 0,
            durationMs: 700,
            easing: 'ease-in-out',
          },
        ],
      },
      {
        id: 'sc-step-2-2',
        order: 1,
        trigger: { type: 'click' },
        actions: [
          {
            type: 'scale',
            targetShapeIds: [ids.scaler],
            scale: 1.6,
            durationMs: 600,
            easing: 'ease-out-cubic',
          },
        ],
      },
      {
        id: 'sc-step-2-3',
        order: 2,
        trigger: { type: 'click' },
        actions: [
          {
            type: 'rotate',
            targetShapeIds: [ids.rotator],
            degrees: 135,
            durationMs: 600,
            easing: 'ease-in-out',
          },
        ],
      },
      {
        id: 'sc-step-2-4',
        order: 3,
        trigger: { type: 'click' },
        actions: [
          {
            type: 'sequence',
            actions: [
              {
                type: 'move',
                targetShapeIds: [ids.combo],
                dx: 0,
                dy: 200,
                durationMs: 500,
                easing: 'ease-in-out',
              },
              { type: 'rotate', targetShapeIds: [ids.combo], degrees: 180, durationMs: 500 },
              { type: 'scale', targetShapeIds: [ids.combo], scale: 0.7, durationMs: 400 },
            ],
          },
        ],
      },
    ],
  }

  const slide3: SlideDefinition = {
    id: 'slide-showcase-3',
    name: 'Timing & groups',
    order: 2,
    camera: cameraForBounds(editor, REGION_3),
    notes:
      'One click builds the dots with a staggered sequence; a timer then drops them together; the last click highlights all three at once.',
    steps: [
      {
        id: 'sc-step-3-1',
        order: 0,
        trigger: { type: 'click' },
        actions: [
          {
            type: 'sequence',
            actions: [
              { type: 'fadeIn', targetShapeIds: [ids.dot1], durationMs: 350 },
              { type: 'wait', durationMs: 250 },
              { type: 'fadeIn', targetShapeIds: [ids.dot2], durationMs: 350 },
              { type: 'wait', durationMs: 250 },
              { type: 'fadeIn', targetShapeIds: [ids.dot3], durationMs: 350 },
            ],
          },
        ],
      },
      {
        id: 'sc-step-3-2',
        order: 1,
        trigger: { type: 'timer', delayMs: 1200 },
        actions: [
          {
            type: 'parallel',
            actions: [
              { type: 'move', targetShapeIds: [ids.dot1], dx: 0, dy: 180, durationMs: 500 },
              {
                type: 'move',
                targetShapeIds: [ids.dot2],
                dx: 0,
                dy: 180,
                durationMs: 500,
                delayMs: 150,
              },
              {
                type: 'move',
                targetShapeIds: [ids.dot3],
                dx: 0,
                dy: 180,
                durationMs: 500,
                delayMs: 300,
              },
            ],
          },
        ],
      },
      {
        id: 'sc-step-3-3',
        order: 2,
        trigger: { type: 'click' },
        actions: [
          {
            type: 'parallel',
            actions: [
              { type: 'highlight', targetShapeIds: [ids.dot1], color: 'light-red' },
              { type: 'highlight', targetShapeIds: [ids.dot2], color: 'light-green' },
              { type: 'highlight', targetShapeIds: [ids.dot3], color: 'light-blue' },
            ],
          },
        ],
      },
    ],
  }

  const slide4: SlideDefinition = {
    id: 'slide-showcase-4',
    name: 'Camera moves',
    order: 3,
    camera: cameraForBounds(editor, REGION_4),
    notes: 'Zoom into Detail A, pan across to Detail B, then pull back out.',
    steps: [
      {
        id: 'sc-step-4-1',
        order: 0,
        trigger: { type: 'click' },
        actions: [
          {
            type: 'camera',
            camera: cameraForBounds(editor, DETAIL_LEFT),
            durationMs: 900,
            easing: 'ease-in-out-cubic',
          },
        ],
      },
      {
        id: 'sc-step-4-2',
        order: 1,
        trigger: { type: 'click' },
        actions: [
          {
            type: 'camera',
            camera: cameraForBounds(editor, DETAIL_RIGHT),
            durationMs: 800,
            easing: 'ease-in-out',
          },
          { type: 'highlight', targetShapeIds: [ids.detailRight], color: 'red', durationMs: 500 },
        ],
      },
      {
        id: 'sc-step-4-3',
        order: 2,
        trigger: { type: 'click' },
        actions: [
          {
            type: 'camera',
            camera: cameraForBounds(editor, REGION_4),
            durationMs: 900,
            easing: 'ease-in-out-cubic',
          },
        ],
      },
    ],
  }

  return {
    id: 'presentation-showcase',
    title: 'Animation Showcase',
    version: PRESENTATION_FORMAT_VERSION,
    slides: [slide1, slide2, slide3, slide4],
  }
}

export const showcaseExample: ExampleDefinition = {
  id: 'showcase',
  name: 'Animation showcase',
  description:
    'Every animation primitive on its own slide: fades/visibility, move/scale/rotate + sequences, waits + staggered parallels + timers, and camera moves.',
  create(editor) {
    createShapes(editor)
    return buildPresentation(editor)
  },
}
