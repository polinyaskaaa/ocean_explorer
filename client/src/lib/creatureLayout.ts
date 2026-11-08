import { creatureWidthPx } from './ocean';

export interface LayoutInput {
  id: string;
  size: string;
  /** Частка шляху скролу (0–1), на якій мешканець має бути в центрі екрана. */
  depthRatio: number;
}

export interface Placement {
  /** Центр по вертикалі від верху доріжки занурення, px. */
  top: number;
  /** Центр по горизонталі, % ширини. */
  left: number;
  width: number;
}

interface Rect {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

/** Ілюстрації мають пропорції 4:3, під ними — підпис. */
const IMAGE_ASPECT = 0.75;
const CAPTION_PX = 44;
/** Запас на бічний дрейф (±11 px в анімації) і повітря між сусідами. */
const GAP_PX = 40;
const SHIFT_STEP_PX = 36;

/**
 * Розставляє мешканців так, щоб вони не налазили один на одного.
 *
 * Кожен вид спершу ставиться на свою глибину, а по горизонталі — у першу вільну
 * «колонку» (порядок колонок чергується, щоб сцена не вишиковувалась у стовпчик).
 * Якщо на цій висоті зайняті всі колонки, вид зсувається трохи глибше — підпис
 * однаково показує його справжню глибину.
 */
export function layoutCreatures(
  items: LayoutInput[],
  viewport: { width: number; height: number },
  scrollScreens: number,
): Map<string, Placement> {
  const { width: vw, height: vh } = viewport;
  const travel = scrollScreens * vh - vh;
  const margin = Math.min(48, vw * 0.04);

  const columns =
    vw < 700 ? [50, 30, 70] : vw < 1100 ? [36, 64, 50, 26, 76] : [34, 62, 48, 76, 26, 55, 41, 69];

  const placed: Rect[] = [];
  const result = new Map<string, Placement>();

  const overlaps = (rect: Rect) =>
    placed.some(
      (other) =>
        rect.x0 < other.x1 + GAP_PX && rect.x1 + GAP_PX > other.x0 && rect.y0 < other.y1 + GAP_PX && rect.y1 + GAP_PX > other.y0,
    );

  const sorted = [...items].sort((a, b) => a.depthRatio - b.depthRatio);

  sorted.forEach((item, index) => {
    const width = creatureWidthPx(item.size, vw);
    const height = width * IMAGE_ASPECT + CAPTION_PX;
    const baseTop = item.depthRatio * travel + vh / 2;
    const order = columns.map((_, i) => columns[(i + index * 3) % columns.length]);

    const rectAt = (leftPct: number, top: number): Rect => {
      const half = width / 2;
      const cx = Math.min(vw - margin - half, Math.max(margin + half, (leftPct / 100) * vw));
      return { x0: cx - half, x1: cx + half, y0: top - height / 2, y1: top + height / 2 };
    };

    for (let shift = 0; shift <= vh * 1.5; shift += SHIFT_STEP_PX) {
      const top = baseTop + shift;
      for (const column of order) {
        const rect = rectAt(column, top);
        if (!overlaps(rect)) {
          placed.push(rect);
          result.set(item.id, { top, left: (((rect.x0 + rect.x1) / 2) / vw) * 100, width });
          return;
        }
      }
    }

    // Місця не знайшлося навіть зі зсувом — ставимо на рідну глибину, як раніше.
    const rect = rectAt(order[0], baseTop);
    placed.push(rect);
    result.set(item.id, { top: baseTop, left: order[0], width });
  });

  return result;
}
