import { Link } from 'react-router-dom';
import { formatDepth } from '../../lib/ocean';
import { useAppSelector } from '../../store/hooks';
import { useOceanProgress } from './useOceanProgress';

export default function OceansPage() {
  const { items, status, error } = useAppSelector((state) => state.oceans);
  const progress = useOceanProgress();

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
    <div className="page oceans">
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
              <Link to={`/ocean/${ocean.slug}`} className="ocean-card" data-ocean={ocean.slug}>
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
    </div>
  );
}
