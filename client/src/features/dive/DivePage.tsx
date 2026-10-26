import { useEffect, useLayoutEffect, useMemo } from 'react';
import { Navigate, useParams } from 'react-router-dom';
import { createOceanModel } from '../../lib/ocean';
import { fetchCreatures } from '../../store/creaturesSlice';
import { resetDive } from '../../store/diveSlice';
import { useAppDispatch, useAppSelector } from '../../store/hooks';
import CreatureModal from './CreatureModal';
import DiveScene from './DiveScene';
import { OceanContext } from './OceanContext';

export default function DivePage() {
  const { slug = '' } = useParams();
  const dispatch = useAppDispatch();

  const oceans = useAppSelector((state) => state.oceans);
  const creatures = useAppSelector((state) => state.creatures);

  const ocean = oceans.items.find((item) => item.slug === slug);
  const current = useMemo(
    () => (ocean ? { ocean, model: createOceanModel(ocean.slug, ocean.maxDepth) } : null),
    [ocean],
  );

  const needsCreatures = creatures.oceanSlug !== slug || creatures.status === 'idle';

  useEffect(() => {
    if (ocean && needsCreatures) dispatch(fetchCreatures(slug));
  }, [dispatch, ocean, slug, needsCreatures]);

  // Новий океан — нове занурення: з поверхні й без глибини попереднього.
  useLayoutEffect(() => {
    dispatch(resetDive());
    window.scrollTo(0, 0);
  }, [dispatch, slug]);

  if (oceans.status === 'succeeded' && !ocean) {
    return <Navigate to="/" replace />;
  }

  const failed = oceans.status === 'failed' || creatures.status === 'failed';
  if (failed) {
    return (
      <div className="center-box">
        <div className="card" style={{ maxWidth: 480 }}>
          <h1>Океан недоступний</h1>
          <p className="muted">{oceans.error ?? creatures.error}</p>
          <p className="muted">
            Переконайтеся, що запущені база даних (<code>npm run db:up</code>) і сервер
            (<code>npm run dev</code>).
          </p>
        </div>
      </div>
    );
  }

  if (!current || needsCreatures || creatures.status !== 'succeeded') {
    return (
      <div className="center-box">
        <div className="spinner" />
      </div>
    );
  }

  return (
    <OceanContext.Provider value={current}>
      <DiveScene key={slug} />
      <CreatureModal />
    </OceanContext.Provider>
  );
}
