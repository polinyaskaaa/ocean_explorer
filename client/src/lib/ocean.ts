import { getOceanProfile, type DepthCurve, type Rgb } from './oceanProfiles';

const DEPTH_CURVE = 2;

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

export interface OceanZone {
  from: number;
  to: number;
  name: string;
  subtitle: string;
}

const ALL_ZONES: OceanZone[] = [
  { from: 0, to: 200, name: 'Епіпелагіаль', subtitle: 'Зона світла' },
  { from: 200, to: 1000, name: 'Мезопелагіаль', subtitle: 'Сутінкова зона' },
  { from: 1000, to: 4000, name: 'Батіпелагіаль', subtitle: 'Зона опівночі' },
  { from: 4000, to: 6000, name: 'Абісопелагіаль', subtitle: 'Безодня' },
  { from: 6000, to: Infinity, name: 'Хадопелагіаль', subtitle: 'Глибоководні западини' },
];

function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t;
}

function interpolate(points: DepthCurve, depth: number): number {
  if (depth <= points[0][0]) return points[0][1];

  for (let i = 1; i < points.length; i += 1) {
    const [prevDepth, prevValue] = points[i - 1];
    const [nextDepth, nextValue] = points[i];
    if (depth <= nextDepth) {
      const t = (depth - prevDepth) / (nextDepth - prevDepth);
      return lerp(prevValue, nextValue, t);
    }
  }

  return points[points.length - 1][1];
}

function rgb([r, g, b]: Rgb) {
  return `rgb(${r}, ${g}, ${b})`;
}

export const WATER_COLUMN_PX = 5200;

export interface LayerWeights {
  surface: number;
  shallow: number;
  mid: number;
  deep: number;
}

export function layerWeights(depth: number): LayerWeights {
  return {
    surface: interpolate([[0, 1], [70, 0.8], [150, 0], [4000, 0]], depth),
    shallow: interpolate([[0, 1], [280, 0.95], [700, 0.3], [1100, 0], [4000, 0]], depth),
    mid: interpolate([[0, 0.15], [300, 0.5], [700, 1], [1500, 1], [2400, 0.4], [4000, 0.15]], depth),
    deep: interpolate([[0, 0], [900, 0], [1500, 0.4], [2400, 0.85], [3200, 1], [4000, 1]], depth),
  };
}

/**
 * Усе, що залежить від конкретного океану: як скрол перетворюється на глибину, які зони
 * проходить занурення, температура, світло й колір води. Будується один раз на океан.
 */
export interface OceanModel {
  slug: string;
  maxDepth: number;
  scrollScreens: number;
  zones: OceanZone[];
  progressToDepth(progress: number): number;
  depthToProgress(depth: number): number;
  zoneAt(depth: number): OceanZone;
  temperatureAt(depth: number): number;
  lightAt(depth: number): number;
  waterColumnGradient(): string;
  waterColumnOffset(depth: number, viewportHeight: number): number;
}

/** 4000 м → 20 екранів, як у MVP 1; Маріанська западина → ~30. */
function scrollScreensFor(maxDepth: number) {
  return Math.round(14 + maxDepth * 0.0015);
}

export function createOceanModel(slug: string, maxDepth: number): OceanModel {
  const profile = getOceanProfile(slug);

  const zones = ALL_ZONES.filter((zone) => zone.from < maxDepth).map((zone) => ({
    ...zone,
    to: Math.min(zone.to, maxDepth),
  }));

  const temperature: DepthCurve = profile.temperature.filter(([depth]) => depth < maxDepth);
  temperature.push([maxDepth, interpolate(profile.temperature, maxDepth)]);

  return {
    slug,
    maxDepth,
    scrollScreens: scrollScreensFor(maxDepth),
    zones,

    progressToDepth: (progress) => maxDepth * clamp01(progress) ** DEPTH_CURVE,
    depthToProgress: (depth) => clamp01(depth / maxDepth) ** (1 / DEPTH_CURVE),

    zoneAt: (depth) => zones.find((zone) => depth < zone.to) ?? zones[zones.length - 1],

    temperatureAt: (depth) => interpolate(temperature, depth),

    lightAt: (depth) =>
      Math.max(
        0,
        profile.lightScale *
          interpolate(
            [
              [0, 1],
              [50, 0.72],
              [200, 0.32],
              [600, 0.08],
              [1000, 0.015],
              [1500, 0],
            ],
            depth,
          ),
      ),

    waterColumnGradient: () => {
      const stops = profile.water
        .filter(([depth]) => depth <= maxDepth)
        .map(([depth, color]) => `${rgb(color)} ${((depth / maxDepth) * 100).toFixed(2)}%`);
      return `linear-gradient(180deg, ${stops.join(', ')})`;
    },

    waterColumnOffset: (depth, viewportHeight) => {
      const travel = Math.max(0, WATER_COLUMN_PX - viewportHeight);
      return -(Math.min(depth, maxDepth) / maxDepth) * travel;
    },
  };
}

export function pressureAt(depth: number): number {
  return 1 + depth / 10;
}

export function formatDepth(depth: number): string {
  return `${Math.round(depth).toLocaleString('uk-UA')} м`;
}

export function formatTemperature(celsius: number): string {
  return `${celsius.toFixed(1).replace('.', ',')} °C`;
}

export function formatPressure(depth: number): string {
  return `${pressureAt(depth).toFixed(1).replace('.', ',')} атм`;
}

const MIN_LENGTH_M = 0.02;
const MAX_LENGTH_M = 18;

export function approximateLengthM(size: string): number | null {
  const normalized = size.replace(',', '.');
  const match = normalized.match(/\d+(?:\.\d+)?/);
  if (!match) return null;

  const unit = / мм(\s|,|$)/.test(normalized) ? 0.001 : / см(\s|,|$)/.test(normalized) ? 0.01 : 1;
  return Number(match[0]) * unit;
}

function sizeFactor(size: string): number | null {
  const length = approximateLengthM(size);
  if (!length) return null;
  const clamped = Math.min(MAX_LENGTH_M, Math.max(MIN_LENGTH_M, length));
  return (Math.log(clamped) - Math.log(MIN_LENGTH_M)) / (Math.log(MAX_LENGTH_M) - Math.log(MIN_LENGTH_M));
}

/** Ширина ілюстрації мешканця в пікселях: логарифмічно від реального розміру тварини. */
export function creatureWidthPx(size: string, viewportWidth: number): number {
  const t = sizeFactor(size);
  if (t === null) return Math.max(96, Math.min(viewportWidth * 0.18, 260));
  const fluid = (viewportWidth * (8 + t * 24)) / 100;
  return Math.round(Math.max(96, Math.min(fluid, 110 + t * 300)));
}
