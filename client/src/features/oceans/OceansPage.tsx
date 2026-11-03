import { Suspense, lazy, useCallback, useRef, useState, type MouseEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { formatDepth } from '../../lib/ocean';
import { fetchCreatures } from '../../store/creaturesSlice';
import { useAppDispatch, useAppSelector } from '../../store/hooks';
import type { GlobeHandle } from '../globe/Globe';
import { useOceanProgress } from './useOceanProgress';

// three.js важить більше за весь інший застосунок, тож вантажимо його окремим чанком:
// список океанів зʼявляється одразу, а глобус — щойно доїде.
const Globe = lazy(() => import('../globe/Globe'));

export default function OceansPage() {
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const { items, status, error } = useAppSelector((state) => state.oceans);
  const progress = useOceanProgress();

  const globeRef = useRef<GlobeHandle>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const [diving, setDiving] = useState<string | null>(null);

  const dive = useCallback(
    async (slug: string) => {
      if (diving) return;
      setDiving(slug);
      // Мешканці вантажаться, поки триває анімація, — щоб після неї не чекати на спінер.
      dispatch(fetchCreatures(slug));
      await globeRef.current?.diveInto(slug);
      navigate(`/ocean/${slug}`);
    },
    [diving, dispatch, navigate],
  );

  const handleCardClick = (event: MouseEvent, slug: string) => {
    // Звичайний клік — з анімацією; Ctrl/Cmd-клік і середня кнопка лишаються посиланням.
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
    event.preventDefault();
    void dive(slug);
  };

  const hoverCard = (slug: string | null) => {
    setHovered(slug);
    globeRef.current?.highlight(slug);
  };

  if (status === 'failed') {
    return (
      <div className="center-box">
        <div className="card" style={{ maxWidth: 480 }}>
          <h1>Океани недоступні</h1>
          <p className="muted">{error}</p>
          <p className="muted">
            Переконайтеся, що запущені база даних (<code>npm run db:up</code>) і сервер
            (<code>npm run dev</code>).
          </p>
        </div>
      </div>
    );
  }

  if (status !== 'succeeded') {
    return (
      <div className="center-box">
        <div className="spinner" />
      </div>
    );
  }

  return (
    <div className={`oceans-home ${diving ? 'oceans-home--diving' : ''}`} data-ocean={diving ?? undefined}>
      <div className="oceans-home__globe">
        <Suspense fallback={<div className="globe"><div className="globe__placeholder" aria-hidden="true" /></div>}>
          <Globe ref={globeRef} oceans={items} progress={progress} onHover={setHovered} onSelect={dive} />
        </Suspense>
        <p className="oceans-home__hint" aria-hidden="true">
          Обертайте планету мишею й клацніть на океан
        </p>
      </div>

      <aside className="oceans-home__panel">
        <header className="oceans__head">
          <h1>Оберіть океан</h1>
          <p className="muted">
            Кожен океан має власних мешканців, температуру й глибину. Найглибший — Тихий: дно
            Маріанської западини лежить майже на 11 км нижче поверхні.
          </p>
        </header>

        <ul className="oceans__list">
          {items.map((ocean) => {
            const done = progress.get(ocean.slug);
            return (
              <li key={ocean.slug}>
                <Link
                  to={`/ocean/${ocean.slug}`}
                  className={`ocean-card ${hovered === ocean.slug ? 'ocean-card--active' : ''}`}
                  data-ocean={ocean.slug}
                  onMouseEnter={() => hoverCard(ocean.slug)}
                  onMouseLeave={() => hoverCard(null)}
                  onFocus={() => hoverCard(ocean.slug)}
                  onBlur={() => hoverCard(null)}
                  onClick={(event) => handleCardClick(event, ocean.slug)}
                >
                  <span className="ocean-card__name">{ocean.name}</span>
                  <span className="ocean-card__description">{ocean.description}</span>
                  <span className="ocean-card__facts">
                    <span>до {formatDepth(ocean.maxDepth)}</span>
                    <span>видів: {ocean.creatureCount}</span>
                    {done !== undefined && (
                      <span className="ocean-card__progress">
                        досліджено {done} з {ocean.creatureCount}
                      </span>
                    )}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </aside>

      <div className="oceans-home__curtain" aria-hidden="true" />
    </div>
  );
}
