import type { EasingName } from '../schemas/presentation'

export type EasingFn = (t: number) => number

export const EASING_FUNCTIONS: Record<EasingName, EasingFn> = {
  linear: (t) => t,
  'ease-in': (t) => t * t,
  'ease-out': (t) => t * (2 - t),
  'ease-in-out': (t) => (t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t),
  'ease-in-cubic': (t) => t * t * t,
  'ease-out-cubic': (t) => 1 - Math.pow(1 - t, 3),
  'ease-in-out-cubic': (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
}

export function getEasing(name: EasingName | undefined): EasingFn {
  return EASING_FUNCTIONS[name ?? 'ease-in-out']
}
