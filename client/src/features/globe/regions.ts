/**
 * Номери океанів у текстурі globe-regions.png (канал R = номер × REGION_STEP).
 * Мають збігатися з REGION_IDS у client/scripts/generate-globe.py.
 */
export const OCEAN_REGION_IDS: Record<string, number> = {
  pacific: 1,
  atlantic: 2,
  indian: 3,
  southern: 4,
  arctic: 5,
};

export const REGION_STEP = 40;

export function slugForRegion(id: number): string | null {
  return Object.keys(OCEAN_REGION_IDS).find((slug) => OCEAN_REGION_IDS[slug] === id) ?? null;
}

export interface OceanAnchor {
  /** Точка, яку глобус повертає до глядача при виборі, і місце підпису. */
  lat: number;
  lon: number;
  /**
   * Кільцевий океан (довкола полюса): підпис ковзає за обертанням, щоб завжди
   * бути на видимому боці, а не ховатися за горизонтом.
   */
  ring?: boolean;
}

export const OCEAN_ANCHORS: Record<string, OceanAnchor> = {
  pacific: { lat: -4, lon: -150 },
  atlantic: { lat: 24, lon: -42 },
  indian: { lat: -20, lon: 78 },
  southern: { lat: -61, lon: 0, ring: true },
  arctic: { lat: 78, lon: 0, ring: true },
};

/** Колір підсвічування регіону на глобусі; збігається з --ocean-accent у oceans.css. */
export const OCEAN_ACCENTS: Record<string, string> = {
  pacific: '#4fb4f0',
  atlantic: '#46d8e0',
  indian: '#5ee6c0',
  southern: '#a9c8ff',
  arctic: '#c7f0ff',
};
