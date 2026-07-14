import { toRichText, type TLDefaultColorStyle, type TLGeoShape, type TLShapePartial } from 'tldraw'

/** Compact builders for the shapes used by the example presentations. */

export function textShape(
  id: TLShapePartial['id'],
  x: number,
  y: number,
  text: string,
  opts: { size?: 's' | 'm' | 'l' | 'xl'; color?: TLDefaultColorStyle; w?: number } = {}
): TLShapePartial {
  return {
    id,
    type: 'text',
    x,
    y,
    props: {
      richText: toRichText(text),
      size: opts.size ?? 'm',
      color: opts.color ?? 'black',
      w: opts.w ?? 400,
      autoSize: false,
      textAlign: 'middle',
    },
  }
}

export function geoShape(
  id: TLShapePartial['id'],
  x: number,
  y: number,
  opts: {
    geo?: TLGeoShape['props']['geo']
    w?: number
    h?: number
    color?: TLDefaultColorStyle
    fill?: 'none' | 'semi' | 'solid' | 'pattern'
    label?: string
  } = {}
): TLShapePartial {
  return {
    id,
    type: 'geo',
    x,
    y,
    props: {
      geo: opts.geo ?? 'rectangle',
      w: opts.w ?? 200,
      h: opts.h ?? 100,
      color: opts.color ?? 'black',
      fill: opts.fill ?? 'semi',
      ...(opts.label !== undefined && { richText: toRichText(opts.label) }),
    },
  }
}
