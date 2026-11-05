export type Rgb = [number, number, number];

/** Пари [глибина в метрах, значення], відсортовані за глибиною. */
export type DepthCurve = [number, number][];

/** Що видно над водою до занурення. */
export interface SurfaceProfile {
  /** Головний обʼєкт біля горизонту. */
  landmark: 'island' | 'volcano' | 'iceberg' | 'pack-ice';
  /** Кит, що пускає фонтан. */
  whale: boolean;
  /** Хто вистрибує з води зграйкою: дельфіни чи косатки. */
  leapers: string | null;
  flyingFish: boolean;
  gulls: boolean;
  /** Світліші плями рифу на мілководді. */
  reef: boolean;
  /** Пасажири крижини поруч із катером. */
  floe: 'penguins' | 'polar-bear' | null;
  aurora: boolean;
  snow: boolean;
}

/**
 * Візуальні та фізичні особливості океану, яких немає в базі: вони описують середовище,
 * а не контент, і змінюються разом із кодом сцени. Назва, глибина й мешканці — з API.
 */
export interface OceanProfile {
  /** Температура води за глибиною, °C. Точки глибші за дно океану відкидаються. */
  temperature: DepthCurve;
  /** Колір товщі води за глибиною; останній стоп має бути не мілкішим за дно. */
  water: [number, Rgb][];
  /** Множник денного світла: під полярною кригою світла менше. */
  lightScale: number;
  surface: SurfaceProfile;
}

const TEMPERATE_SURFACE: SurfaceProfile = {
  landmark: 'island',
  whale: true,
  leapers: '/creatures/dolphin.svg',
  flyingFish: true,
  gulls: true,
  reef: false,
  floe: null,
  aurora: false,
  snow: false,
};

const ATLANTIC: OceanProfile = {
  temperature: [
    [0, 24],
    [100, 19],
    [300, 11],
    [700, 6],
    [1200, 4],
    [2500, 2.6],
    [4000, 2],
    [6000, 2.2],
    [8376, 2.6],
  ],
  water: [
    [0, [96, 200, 224]],
    [60, [48, 158, 200]],
    [200, [20, 104, 158]],
    [600, [10, 58, 106]],
    [1200, [6, 30, 64]],
    [2200, [4, 16, 38]],
    [4000, [2, 7, 18]],
    [11000, [1, 4, 10]],
  ],
  lightScale: 1,
  surface: TEMPERATE_SURFACE,
};

export const OCEAN_PROFILES: Record<string, OceanProfile> = {
  pacific: {
    // У западинах вода трохи тепліє: її стискає тиск (адіабатичне нагрівання).
    temperature: [
      [0, 27],
      [100, 22],
      [300, 11],
      [700, 5],
      [1200, 3.5],
      [2500, 2],
      [4000, 1.5],
      [6000, 1.6],
      [10994, 2.4],
    ],
    water: [
      [0, [64, 172, 222]],
      [60, [32, 128, 198]],
      [200, [14, 84, 152]],
      [600, [8, 46, 100]],
      [1200, [5, 24, 58]],
      [2200, [3, 13, 34]],
      [4000, [2, 7, 20]],
      [11000, [1, 3, 10]],
    ],
    lightScale: 1,
    surface: { ...TEMPERATE_SURFACE, landmark: 'volcano' },
  },

  atlantic: ATLANTIC,

  indian: {
    temperature: [
      [0, 28],
      [100, 24],
      [300, 13],
      [700, 7],
      [1200, 4.5],
      [2500, 2.2],
      [4000, 1.4],
      [7290, 1.6],
    ],
    water: [
      [0, [92, 216, 214]],
      [60, [40, 172, 190]],
      [200, [18, 112, 150]],
      [600, [10, 60, 104]],
      [1200, [6, 30, 62]],
      [2200, [4, 16, 36]],
      [4000, [2, 8, 19]],
      [11000, [1, 4, 10]],
    ],
    lightScale: 1,
    surface: { ...TEMPERATE_SURFACE, whale: false, reef: true },
  },

  // Під холодним поверхневим шаром лежить тепліша Циркумполярна глибинна вода.
  southern: {
    temperature: [
      [0, 0],
      [100, -1.2],
      [300, 0.8],
      [700, 1.5],
      [1500, 1],
      [3000, 0.2],
      [5000, -0.4],
      [7434, -0.2],
    ],
    water: [
      [0, [128, 176, 186]],
      [60, [72, 132, 152]],
      [200, [34, 84, 112]],
      [600, [14, 44, 72]],
      [1200, [7, 24, 44]],
      [2200, [4, 13, 28]],
      [4000, [2, 7, 16]],
      [11000, [1, 4, 9]],
    ],
    lightScale: 0.9,
    surface: {
      ...TEMPERATE_SURFACE,
      landmark: 'iceberg',
      leapers: '/creatures/orca.svg',
      flyingFish: false,
      floe: 'penguins',
      snow: true,
    },
  },

  // Атлантичні води заходять під кригу шаром, теплішим за поверхню.
  arctic: {
    temperature: [
      [0, -1.5],
      [50, -1.7],
      [200, 0],
      [400, 1.5],
      [800, 0.5],
      [1500, -0.6],
      [3000, -0.9],
      [5550, -0.7],
    ],
    water: [
      [0, [134, 176, 190]],
      [40, [80, 130, 152]],
      [200, [30, 74, 100]],
      [600, [14, 40, 62]],
      [1200, [7, 22, 40]],
      [2200, [4, 12, 26]],
      [4000, [2, 6, 15]],
      [11000, [1, 4, 9]],
    ],
    lightScale: 0.72,
    surface: {
      ...TEMPERATE_SURFACE,
      landmark: 'pack-ice',
      leapers: null,
      flyingFish: false,
      floe: 'polar-bear',
      aurora: true,
      snow: true,
    },
  },
};

export function getOceanProfile(slug: string): OceanProfile {
  return OCEAN_PROFILES[slug] ?? ATLANTIC;
}
