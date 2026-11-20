import { forwardRef, useEffect } from 'react';
import { createOceanModel, formatDepth, formatTemperature } from '../../lib/ocean';
import { useAppSelector } from '../../store/hooks';
import type { Ocean } from '../../types';

interface Props {
  ocean: Ocean;
  index: number;
  total: number;
  explored: number | undefined;
  diving: boolean;
  onClose(): void;
  onDive(): void;
}

const PREVIEW_COUNT = 8;

/** Довідка про обраний океан поверх глобуса: факти, хто тут живе, кнопка занурення. */
const OceanPanel = forwardRef<HTMLElement, Props>(function OceanPanel(
  { ocean, index, total, explored, diving, onClose, onDive },
  ref,
) {
  const creatures = useAppSelector((state) =>
    state.creatures.oceanSlug === ocean.slug ? state.creatures.items : [],
  );
  const model = createOceanModel(ocean.slug, ocean.maxDepth);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const facts: [string, string][] = [
    ['Найглибша точка', ocean.deepestPoint],
    ['Дно', formatDepth(ocean.maxDepth)],
    ['Вода біля поверхні', formatTemperature(model.temperatureAt(0))],
    ['Зон занурення', String(model.zones.length)],
  ];

  const shown = creatures.slice(0, PREVIEW_COUNT);
  const rest = Math.max(0, ocean.creatureCount - shown.length);

  return (
    <aside ref={ref} className="ocean-panel frame" data-ocean={ocean.slug} aria-label={ocean.name}>
      <button type="button" className="ocean-panel__close" onClick={onClose} aria-label="Закрити й повернутися до глобуса">
        ×
      </button>

      <p className="eyebrow">
        Океан {String(index + 1).padStart(2, '0')} / {String(total).padStart(2, '0')}
      </p>
      <h2>{ocean.name}</h2>
      <p className="ocean-panel__description">{ocean.description}</p>

      <dl className="ocean-panel__facts">
        {facts.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>

      <div className="ocean-panel__life">
        <p className="section-label">
          Хто тут живе <span>{ocean.creatureCount} видів</span>
        </p>
        <ul>
          {shown.map((creature) => (
            <li key={creature.id} title={creature.name}>
              <img src={creature.imageUrl} alt={creature.name} />
            </li>
          ))}
          {rest > 0 && shown.length > 0 && <li className="ocean-panel__more">+{rest}</li>}
        </ul>
      </div>

      {explored !== undefined && (
        <div className="ocean-panel__progress">
          <span>
            Досліджено {explored} з {ocean.creatureCount}
          </span>
          <i style={{ width: `${(explored / Math.max(1, ocean.creatureCount)) * 100}%` }} />
        </div>
      )}

      <div className="ocean-panel__actions">
        <button type="button" className="btn" onClick={onDive} disabled={diving}>
          Пірнути
        </button>
        <button type="button" className="btn btn--ghost" onClick={onClose}>
          До глобуса
        </button>
      </div>
    </aside>
  );
});

export default OceanPanel;
