import { Suspense, lazy, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { fetchCreatures } from '../../store/creaturesSlice';
import { useAppDispatch, useAppSelector } from '../../store/hooks';
import type { GlobeHandle } from '../globe/Globe';
import OceanPanel from './OceanPanel';
import { useOceanProgress } from './useOceanProgress';

// three.js важить більше за весь інший застосунок, тож вантажимо його окремим чанком.
const Globe = lazy(() => import('../globe/Globe'));

const PANEL_BREAKPOINT = 820;

export default function OceansPage() {
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const { items, status, error } = useAppSelector((state) => state.oceans);
  const progress = useOceanProgress();

  const globeRef = useRef<GlobeHandle>(null);
  const panelRef = useRef<HTMLElement>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [diving, setDiving] = useState<string | null>(null);
  const [globeFailed, setGlobeFailed] = useState(false);

  const select = useCallback(
    (slug: string) => {
      setSelected(slug);
      // Мешканці потрібні і для панелі, і для занурення — вантажимо одразу.
      dispatch(fetchCreatures(slug));
    },
    [dispatch],
  );

  const close = useCallback(() => setSelected(null), []);

  const dive = useCallback(
    async (slug: string) => {
      if (diving) return;
      setDiving(slug);
      dispatch(fetchCreatures(slug));
      await globeRef.current?.diveInto(slug);
      navigate(`/ocean/${slug}`);
    },
    [diving, dispatch, navigate],
  );

  // Відкрита панель закриває частину екрана — глобус зсувається у вільну частину.
  useLayoutEffect(() => {
    const update = () => {
      const panel = panelRef.current;
      if (!panel) {
        globeRef.current?.setInset(0, 0);
        return;
      }
      const narrow = window.innerWidth < PANEL_BREAKPOINT;
      const rect = panel.getBoundingClientRect();
      globeRef.current?.setInset(narrow ? 0 : window.innerWidth - rect.left, narrow ? window.innerHeight - rect.top : 0);
    };
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, [selected]);

  useEffect(() => {
    document.body.classList.add('is-explorer');
    return () => document.body.classList.remove('is-explorer');
  }, []);

  if (status === 'failed') {
    return (
      <div className="center-box">
        <div className="card frame" style={{ maxWidth: 480 }}>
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

  const selectedIndex = items.findIndex((ocean) => ocean.slug === selected);
  const selectedOcean = selectedIndex >= 0 ? items[selectedIndex] : null;

  return (
    <div
      className={`explorer ${selectedOcean ? 'explorer--open' : ''} ${diving ? 'explorer--diving' : ''}`}
      data-ocean={diving ?? selected ?? undefined}
    >
      <div className="explorer__globe">
        <Suspense fallback={<div className="globe"><div className="globe__placeholder" aria-hidden="true" /></div>}>
          <Globe
            ref={globeRef}
            oceans={items}
            selected={diving ?? selected}
            onSelect={select}
            onFail={() => setGlobeFailed(true)}
          />
        </Suspense>
      </div>

      <header className="explorer__intro">
        <p className="eyebrow">
          {items.length} океанів · {new Set(items.flatMap((ocean) => ocean.creatureIds)).size} видів
        </p>
        <h1>Оберіть океан</h1>
      </header>

      {/* З клавіатури й без WebGL океан обирають тут; при глобусі список видно лише у фокусі. */}
      <nav className={`explorer__list ${globeFailed ? 'explorer__list--visible' : ''}`} aria-label="Океани">
        {items.map((ocean) => (
          <button
            key={ocean.slug}
            type="button"
            data-ocean={ocean.slug}
            className={ocean.slug === selected ? 'is-active' : ''}
            onClick={() => select(ocean.slug)}
          >
            {ocean.name}
          </button>
        ))}
      </nav>

      <p className="explorer__hint" aria-hidden="true">
        Перетягуйте, щоб обертати · натисніть на океан
      </p>

      {selectedOcean && (
        <OceanPanel
          key={selectedOcean.slug}
          ref={panelRef}
          ocean={selectedOcean}
          index={selectedIndex}
          total={items.length}
          explored={progress.get(selectedOcean.slug)}
          diving={Boolean(diving)}
          onClose={close}
          onDive={() => void dive(selectedOcean.slug)}
        />
      )}

      <div className="explorer__curtain" aria-hidden="true" />
    </div>
  );
}
