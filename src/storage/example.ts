import { createShapeId, toRichText, type Editor } from 'tldraw'
import {
  PRESENTATION_FORMAT_VERSION,
  type Presentation,
  type SlideDefinition,
} from '../schemas/presentation'
import { cameraForBounds } from '../utils/camera'

/**
 * The proof-of-concept example: three slides demonstrating fades, movement,
 * parallel + timer steps, camera actions, and highlights.
 */

const ids = {
  title: createShapeId('ex-title'),
  subtitle: createShapeId('ex-subtitle'),
  arrow: createShapeId('ex-arrow'),
  boxEditor: createShapeId('ex-box-editor'),
  boxEngine: createShapeId('ex-box-engine'),
  boxPlayer: createShapeId('ex-box-player'),
  detail: createShapeId('ex-detail'),
  part1: createShapeId('ex-part-1'),
  part2: createShapeId('ex-part-2'),
  part3: createShapeId('ex-part-3'),
}

const REGION_1 = { x: 0, y: 0, w: 900, h: 620 }
const REGION_2 = { x: 1200, y: 0, w: 900, h: 620 }
const REGION_3 = { x: 2400, y: 0, w: 900, h: 620 }
const DETAIL_BOUNDS = { x: 1780, y: 380, w: 280, h: 200 }

export function hasExampleShapes(editor: Editor): boolean {
  return editor.getShape(ids.title) !== undefined
}

function createExampleShapes(editor: Editor): void {
  editor.createShapes([
    // Slide 1: introduction
    {
      id: ids.title,
      type: 'text',
      x: 150,
      y: 130,
      props: {
        richText: toRichText('tldraw Present'),
        size: 'xl',
        w: 600,
        autoSize: false,
        textAlign: 'middle',
        color: 'blue',
      },
    },
    {
      id: ids.subtitle,
      type: 'text',
      x: 150,
      y: 230,
      props: {
        richText: toRichText('Animated presentations on an infinite canvas'),
        size: 'm',
        w: 600,
        autoSize: false,
        textAlign: 'middle',
        color: 'grey',
      },
    },
    {
      id: ids.arrow,
      type: 'geo',
      x: 130,
      y: 400,
      props: {
        geo: 'arrow-right',
        w: 180,
        h: 90,
        color: 'orange',
        fill: 'semi',
      },
    },
    // Slide 2: building blocks + zoom detail
    {
      id: ids.boxEditor,
      type: 'geo',
      x: 1280,
      y: 120,
      props: {
        geo: 'rectangle',
        w: 220,
        h: 110,
        color: 'blue',
        fill: 'semi',
        richText: toRichText('Editor'),
      },
    },
    {
      id: ids.boxEngine,
      type: 'geo',
      x: 1580,
      y: 120,
      props: {
        geo: 'rectangle',
        w: 220,
        h: 110,
        color: 'violet',
        fill: 'semi',
        richText: toRichText('Engine'),
      },
    },
    {
      id: ids.boxPlayer,
      type: 'geo',
      x: 1430,
      y: 300,
      props: {
        geo: 'ellipse',
        w: 220,
        h: 110,
        color: 'green',
        fill: 'semi',
        richText: toRichText('Player'),
      },
    },
    {
      id: ids.detail,
      type: 'geo',
      x: DETAIL_BOUNDS.x + 30,
      y: DETAIL_BOUNDS.y + 40,
      props: {
        geo: 'cloud',
        w: 220,
        h: 120,
        color: 'grey',
        fill: 'semi',
        richText: toRichText('Zoom target'),
      },
    },
    // Slide 3: diagram with highlights
    {
      id: ids.part1,
      type: 'geo',
      x: 2460,
      y: 180,
      props: {
        geo: 'rectangle',
        w: 240,
        h: 140,
        color: 'black',
        fill: 'semi',
        richText: toRichText('1. Capture'),
      },
    },
    {
      id: ids.part2,
      type: 'geo',
      x: 2740,
      y: 180,
      props: {
        geo: 'rectangle',
        w: 240,
        h: 140,
        color: 'black',
        fill: 'semi',
        richText: toRichText('2. Animate'),
      },
    },
    {
      id: ids.part3,
      type: 'geo',
      x: 3020,
      y: 180,
      props: {
        geo: 'rectangle',
        w: 240,
        h: 140,
        color: 'black',
        fill: 'semi',
        richText: toRichText('3. Restore'),
      },
    },
  ])
}

function buildExamplePresentation(editor: Editor): Presentation {
  const slide1: SlideDefinition = {
    id: 'slide-example-1',
    name: 'Introduction',
    order: 0,
    camera: cameraForBounds(editor, REGION_1),
    notes: 'Welcome. First click fades in the title, second moves the arrow.',
    steps: [
      {
        id: 'step-1-1',
        order: 0,
        trigger: { type: 'click' },
        actions: [
          {
            type: 'fadeIn',
            targetShapeIds: [ids.title],
            durationMs: 600,
            easing: 'ease-out',
          },
        ],
      },
      {
        id: 'step-1-2',
        order: 1,
        trigger: { type: 'click' },
        actions: [
          {
            type: 'move',
            targetShapeIds: [ids.arrow],
            dx: 420,
            dy: 0,
            durationMs: 700,
            easing: 'ease-in-out',
          },
        ],
      },
    ],
  }

  const slide2: SlideDefinition = {
    id: 'slide-example-2',
    name: 'Building blocks',
    order: 1,
    camera: cameraForBounds(editor, REGION_2),
    notes: 'Two boxes appear together; the third appears after one second; then we zoom in.',
    steps: [
      {
        id: 'step-2-1',
        order: 0,
        trigger: { type: 'click' },
        actions: [
          {
            type: 'parallel',
            actions: [
              { type: 'fadeIn', targetShapeIds: [ids.boxEditor], durationMs: 500 },
              { type: 'fadeIn', targetShapeIds: [ids.boxEngine], durationMs: 500 },
            ],
          },
        ],
      },
      {
        id: 'step-2-2',
        order: 1,
        trigger: { type: 'timer', delayMs: 1000 },
        actions: [{ type: 'fadeIn', targetShapeIds: [ids.boxPlayer], durationMs: 500 }],
      },
      {
        id: 'step-2-3',
        order: 2,
        trigger: { type: 'click' },
        actions: [
          {
            type: 'camera',
            camera: cameraForBounds(editor, DETAIL_BOUNDS),
            durationMs: 900,
            easing: 'ease-in-out-cubic',
          },
        ],
      },
    ],
  }

  const slide3: SlideDefinition = {
    id: 'slide-example-3',
    name: 'How it works',
    order: 2,
    camera: cameraForBounds(editor, REGION_3),
    notes: 'Each click highlights one part of the pipeline. The last click ends the show.',
    steps: [
      {
        id: 'step-3-1',
        order: 0,
        trigger: { type: 'click' },
        actions: [
          { type: 'highlight', targetShapeIds: [ids.part1], color: 'red', durationMs: 600 },
        ],
      },
      {
        id: 'step-3-2',
        order: 1,
        trigger: { type: 'click' },
        actions: [
          { type: 'highlight', targetShapeIds: [ids.part2], color: 'blue', durationMs: 600 },
        ],
      },
      {
        id: 'step-3-3',
        order: 2,
        trigger: { type: 'click' },
        actions: [
          { type: 'highlight', targetShapeIds: [ids.part3], color: 'green', durationMs: 600 },
        ],
      },
    ],
  }

  return {
    id: 'presentation-example',
    title: 'Example Presentation',
    version: PRESENTATION_FORMAT_VERSION,
    slides: [slide1, slide2, slide3],
  }
}

/**
 * Replace the current page contents with the example shapes and return the
 * matching presentation definition.
 */
export function loadExample(editor: Editor): Presentation {
  const existing = [...editor.getCurrentPageShapeIds()]
  if (existing.length) editor.deleteShapes(existing)
  createExampleShapes(editor)
  return buildExamplePresentation(editor)
}
