import type { Experiment } from './Measurement';
import type { FigureId } from '../Figures';

export type Curve = [name: string, value: (x: number) => number];

export type Drawing =
  | { kind: 'measurement'; experiment: Experiment; stage?: number }
  | { kind: 'plot'; x: string; y: string; xmax: number; ymin: number; ymax: number; curves: Curve[] }
  | { kind: 'bars'; unit: string; values: [name: string, amount: number][] }
  | { kind: 'vectors'; a: [number, number]; b: [number, number]; unit: string; axes?: [string, string]; labels?: [string, string, string] }
  | { kind: 'matrix'; rows: [string, string]; cols: [string, string]; cells: [string, string, string, string] }
  | { kind: 'circuit'; figure: FigureId }
  | { kind: 'split'; left: Drawing; right: Drawing; leftTitle?: string; rightTitle?: string }
  | { kind: 'hydraulic'; broken?: boolean }
  | { kind: 'arrows-compare' }
  | { kind: 'short-open' }
  | { kind: 'source-turnoff' }
  | { kind: 'laplace-bridge' }
  | { kind: 'connection-types' }
  | { kind: 'gate' }
  | { kind: 'capacitor'; initial: number; final: number }
  | { kind: 'harmonics'; from: number; to: number }
  | { kind: 'cascade'; shuntFirst: boolean }
  | { kind: 'rotation' }
  | { kind: 'fields' }
  | { kind: 'wave'; reflection: number; attenuation: number };

export interface Shot {
  title?: string;
  caption: string;
  equation: string;
  drawing: Drawing;
}

export const shot = (
  caption: string,
  equation: string,
  drawing: Drawing,
  title?: string,
): Shot => ({ title, caption, equation, drawing });

export const bars = (unit: string, ...values: [string, number][]): Drawing => ({
  kind: 'bars',
  unit,
  values,
});

export const plot = (
  x: string,
  y: string,
  xmax: number,
  ymin: number,
  ymax: number,
  ...curves: Curve[]
): Drawing => ({ kind: 'plot', x, y, xmax, ymin, ymax, curves });

export const circuit = (figure: FigureId): Drawing => ({ kind: 'circuit', figure });

export const vectors = (
  a: [number, number],
  b: [number, number],
  unit: string,
  axes?: [string, string],
  labels?: [string, string, string],
): Drawing => ({ kind: 'vectors', a, b, unit, axes, labels });

export const matrix = (
  rows: [string, string],
  cols: [string, string],
  cells: [string, string, string, string],
): Drawing => ({ kind: 'matrix', rows, cols, cells });

export const wave = (reflection: number, attenuation = 0): Drawing => ({
  kind: 'wave',
  reflection,
  attenuation,
});

export const split = (
  left: Drawing,
  right: Drawing,
  leftTitle?: string,
  rightTitle?: string,
): Drawing => ({ kind: 'split', left, right, leftTitle, rightTitle });

export const tau = 2 * Math.PI;
export const sine = (x: number) => Math.sin(tau * x);
