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
 * "Rocket launch": a small story deck built around timer chains — a countdown
 * that runs itself, a lift-off with parallel motion, a starfield with
 * staggered fades, and a zoom to the moon.
 */

const ids = {
  pad: createShapeId('rl-pad'),
  body: createShapeId('rl-body'),
  nose: createShapeId('rl-nose'),
  flame: createShapeId('rl-flame'),
  count3: createShapeId('rl-count-3'),
  count2: createShapeId('rl-count-2'),
  count1: createShapeId('rl-count-1'),
  liftoff: createShapeId('rl-liftoff'),

  star1: createShapeId('rl-star-1'),
  star2: createShapeId('rl-star-2'),
  star3: createShapeId('rl-star-3'),
  star4: createShapeId('rl-star-4'),
  star5: createShapeId('rl-star-5'),
  moon: createShapeId('rl-moon'),

  banner: createShapeId('rl-banner'),
  burst: createShapeId('rl-burst'),
}

const REGION_1 = { x: 0, y: 0, w: 900, h: 620 }
const REGION_2 = { x: 1200, y: 0, w: 900, h: 620 }
const REGION_3 = { x: 2400, y: 0, w: 900, h: 620 }
const MOON_BOUNDS = { x: 1860, y: 80, w: 260, h: 260 }

function createShapes(editor: Editor): void {
  editor.createShapes([
    // Slide 1: launch pad
    geoShape(ids.pad, 360, 500, { w: 180, h: 26, color: 'grey', fill: 'solid' }),
    geoShape(ids.body, 400, 320, { w: 100, h: 180, color: 'blue', fill: 'solid' }),
    geoShape(ids.nose, 400, 250, { geo: 'triangle', w: 100, h: 70, color: 'red', fill: 'solid' }),
    geoShape(ids.flame, 420, 505, {
      geo: 'triangle',
      w: 60,
      h: 80,
      color: 'orange',
      fill: 'solid',
    }),
    textShape(ids.count3, 100, 180, '3', { size: 'xl', color: 'red', w: 120 }),
    textShape(ids.count2, 100, 180, '2', { size: 'xl', color: 'orange', w: 120 }),
    textShape(ids.count1, 100, 180, '1', { size: 'xl', color: 'green', w: 120 }),
    textShape(ids.liftoff, 60, 300, 'Lift-off!', { size: 'xl', color: 'violet', w: 240 }),

    // Slide 2: space
    geoShape(ids.star1, 1290, 110, { geo: 'star', w: 46, h: 46, color: 'yellow', fill: 'solid' }),
    geoShape(ids.star2, 1480, 220, { geo: 'star', w: 30, h: 30, color: 'yellow', fill: 'solid' }),
    geoShape(ids.star3, 1650, 90, { geo: 'star', w: 38, h: 38, color: 'yellow', fill: 'solid' }),
    geoShape(ids.star4, 1420, 430, { geo: 'star', w: 26, h: 26, color: 'yellow', fill: 'solid' }),
    geoShape(ids.star5, 1740, 380, { geo: 'star', w: 42, h: 42, color: 'yellow', fill: 'solid' }),
    geoShape(ids.moon, MOON_BOUNDS.x + 40, MOON_BOUNDS.y + 40, {
      geo: 'ellipse',
      w: 180,
      h: 180,
      color: 'grey',
      fill: 'semi',
      label: 'Moon',
    }),

    // Slide 3: mission complete
    textShape(ids.banner, 2600, 220, 'Mission complete!', { size: 'xl', color: 'green', w: 520 }),
    geoShape(ids.burst, 2680, 340, {
      geo: 'star',
      w: 170,
      h: 170,
      color: 'yellow',
      fill: 'semi',
    }),
  ])
}

function buildPresentation(editor: Editor): Presentation {
  const flightPath = { dx: 0, dy: -620 }

  const slide1: SlideDefinition = {
    id: 'slide-launch-1',
    name: 'Countdown',
    order: 0,
    camera: cameraForBounds(editor, REGION_1),
    notes:
      'One click starts the countdown; the rest runs on timers — 3, 2, 1, then lift-off with the flame and both rocket stages moving in parallel.',
    steps: [
      {
        id: 'rl-step-1-1',
        order: 0,
        trigger: { type: 'click' },
        actions: [{ type: 'fadeIn', targetShapeIds: [ids.count3], durationMs: 300 }],
      },
      {
        id: 'rl-step-1-2',
        order: 1,
        trigger: { type: 'timer', delayMs: 800 },
        actions: [
          { type: 'disappear', targetShapeIds: [ids.count3] },
          { type: 'appear', targetShapeIds: [ids.count2] },
        ],
      },
      {
        id: 'rl-step-1-3',
        order: 2,
        trigger: { type: 'timer', delayMs: 800 },
        actions: [
          { type: 'disappear', targetShapeIds: [ids.count2] },
          { type: 'appear', targetShapeIds: [ids.count1] },
        ],
      },
      {
        id: 'rl-step-1-4',
        order: 3,
        trigger: { type: 'timer', delayMs: 800 },
        actions: [
          { type: 'disappear', targetShapeIds: [ids.count1] },
          { type: 'fadeIn', targetShapeIds: [ids.flame], durationMs: 200 },
          { type: 'appear', targetShapeIds: [ids.liftoff] },
          {
            type: 'parallel',
            actions: [
              {
                type: 'move',
                targetShapeIds: [ids.nose],
                ...flightPath,
                durationMs: 1200,
                easing: 'ease-in-cubic',
              },
              {
                type: 'move',
                targetShapeIds: [ids.body],
                ...flightPath,
                durationMs: 1200,
                easing: 'ease-in-cubic',
              },
              {
                type: 'move',
                targetShapeIds: [ids.flame],
                ...flightPath,
                durationMs: 1200,
                easing: 'ease-in-cubic',
              },
            ],
          },
        ],
      },
    ],
  }

  const slide2: SlideDefinition = {
    id: 'slide-launch-2',
    name: 'In space',
    order: 1,
    camera: cameraForBounds(editor, REGION_2),
    notes:
      'Stars twinkle in with staggered delays inside one parallel group, then the camera closes in on the moon and it swells slightly on a timer.',
    steps: [
      {
        id: 'rl-step-2-1',
        order: 0,
        trigger: { type: 'click' },
        actions: [
          {
            type: 'parallel',
            actions: [
              { type: 'fadeIn', targetShapeIds: [ids.star1], durationMs: 400 },
              { type: 'fadeIn', targetShapeIds: [ids.star2], durationMs: 400, delayMs: 150 },
              { type: 'fadeIn', targetShapeIds: [ids.star3], durationMs: 400, delayMs: 300 },
              { type: 'fadeIn', targetShapeIds: [ids.star4], durationMs: 400, delayMs: 450 },
              { type: 'fadeIn', targetShapeIds: [ids.star5], durationMs: 400, delayMs: 600 },
            ],
          },
        ],
      },
      {
        id: 'rl-step-2-2',
        order: 1,
        trigger: { type: 'click' },
        actions: [
          {
            type: 'camera',
            camera: cameraForBounds(editor, MOON_BOUNDS),
            durationMs: 1000,
            easing: 'ease-in-out-cubic',
          },
        ],
      },
      {
        id: 'rl-step-2-3',
        order: 2,
        trigger: { type: 'timer', delayMs: 800 },
        actions: [
          {
            type: 'scale',
            targetShapeIds: [ids.moon],
            scale: 1.15,
            durationMs: 500,
            easing: 'ease-out',
          },
        ],
      },
      {
        id: 'rl-step-2-4',
        order: 3,
        trigger: { type: 'click' },
        actions: [
          {
            type: 'camera',
            camera: cameraForBounds(editor, REGION_2),
            durationMs: 900,
            easing: 'ease-in-out-cubic',
          },
        ],
      },
    ],
  }

  const slide3: SlideDefinition = {
    id: 'slide-launch-3',
    name: 'Mission complete',
    order: 2,
    camera: cameraForBounds(editor, REGION_3),
    notes: 'Banner fades in while the star spins; a final click highlights the banner.',
    steps: [
      {
        id: 'rl-step-3-1',
        order: 0,
        trigger: { type: 'click' },
        actions: [
          {
            type: 'parallel',
            actions: [
              { type: 'fadeIn', targetShapeIds: [ids.banner], durationMs: 700 },
              {
                type: 'rotate',
                targetShapeIds: [ids.burst],
                degrees: 360,
                durationMs: 1000,
                easing: 'ease-in-out',
              },
            ],
          },
        ],
      },
      {
        id: 'rl-step-3-2',
        order: 1,
        trigger: { type: 'click' },
        actions: [{ type: 'highlight', targetShapeIds: [ids.banner], color: 'light-green' }],
      },
    ],
  }

  return {
    id: 'presentation-launch',
    title: 'Rocket Launch',
    version: PRESENTATION_FORMAT_VERSION,
    slides: [slide1, slide2, slide3],
  }
}

export const launchExample: ExampleDefinition = {
  id: 'launch',
  name: 'Rocket launch',
  description:
    'A story deck driven by timer chains: an automatic countdown, lift-off with parallel motion, staggered starfield, and a camera trip to the moon.',
  create(editor) {
    createShapes(editor)
    return buildPresentation(editor)
  },
}
