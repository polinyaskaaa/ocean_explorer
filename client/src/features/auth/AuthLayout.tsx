import type { FormEvent, ReactNode } from 'react';
import { formatDepth } from '../../lib/ocean';
import { useAppSelector } from '../../store/hooks';

interface Props {
  eyebrow: string;
  title: string;
  lead: string;
  onSubmit(event: FormEvent): void;
  children: ReactNode;
  footer: ReactNode;
}

/**
 * Спільний макет входу й реєстрації: ліворуч — шкала глибин п'яти океанів,
 * праворуч — форма в рамці приладу.
 */
export default function AuthLayout({ eyebrow, title, lead, onSubmit, children, footer }: Props) {
  const oceans = useAppSelector((state) => state.oceans.items);
  const deepest = Math.max(1, ...oceans.map((ocean) => ocean.maxDepth));

  // Поділка стоїть на справжній глибині, а підпис зсувається, якщо налазить на сусіда
  // (Індійський і Південний відрізняються лише на 144 м).
  const MIN_GAP = 5;
  let previous = 0;
  const marks = [...oceans]
    .sort((a, b) => a.maxDepth - b.maxDepth)
    .map((ocean) => {
      const top = (ocean.maxDepth / deepest) * 100;
      const labelTop = Math.max(top, previous + MIN_GAP);
      previous = labelTop;
      return { ocean, top, shift: labelTop - top };
    });

  return (
    <div className="auth">
      <aside className="auth__gauge" aria-hidden="true">
        <p className="eyebrow">Глибина дна, м</p>
        <div className="auth__scale">
          <span className="auth__mark auth__mark--surface" style={{ top: 0 }}>
            <i />0 — поверхня
          </span>
          {marks.map(({ ocean, top, shift }) => (
            <span key={ocean.slug} className="auth__mark" data-ocean={ocean.slug} style={{ top: `${top}%` }}>
              <i />
              <span style={{ ['--shift' as string]: `${shift * 5.6}px` }}>
                {formatDepth(ocean.maxDepth)} — {ocean.name.replace(' океан', '')}
              </span>
            </span>
          ))}
        </div>
      </aside>

      <form className="auth__form frame" onSubmit={onSubmit}>
        <p className="eyebrow">{eyebrow}</p>
        <h1>{title}</h1>
        <p className="muted auth__lead">{lead}</p>
        {children}
        <div className="auth__footer">{footer}</div>
      </form>
    </div>
  );
}
