import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { formatDepth } from '../../lib/ocean';
import type { Ocean } from '../../types';
import { GlobeRenderer } from './GlobeRenderer';

export interface GlobeHandle {
  highlight(slug: string | null): void;
  diveInto(slug: string): Promise<void>;
}

interface Props {
  oceans: Ocean[];
  progress: Map<string, number>;
  onHover(slug: string | null): void;
  onSelect(slug: string): void;
}

const Globe = forwardRef<GlobeHandle, Props>(function Globe({ oceans, progress, onHover, onSelect }, ref) {
  const containerRef = useRef<HTMLDivElement>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);
  const labelRefs = useRef(new Map<string, HTMLElement>());
  const rendererRef = useRef<GlobeRenderer | null>(null);
  const callbacksRef = useRef({ onHover, onSelect });
  callbacksRef.current = { onHover, onSelect };

  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [hovered, setHovered] = useState<string | null>(null);

  useImperativeHandle(ref, () => ({
    highlight: (slug) => rendererRef.current?.highlight(slug),
    diveInto: (slug) => rendererRef.current?.diveInto(slug) ?? Promise.resolve(),
  }));

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;

    let cancelled = false;
    let renderer: GlobeRenderer | null = null;

    GlobeRenderer.create(container, {
      onHover: (slug, x, y) => {
        const tooltip = tooltipRef.current;
        if (tooltip && slug) tooltip.style.transform = `translate(${x + 18}px, ${y + 18}px)`;
        setHovered(slug);
        callbacksRef.current.onHover(slug);
      },
      onSelect: (slug) => callbacksRef.current.onSelect(slug),
    })
      .then((created) => {
        if (cancelled) {
          created.dispose();
          return;
        }
        renderer = created;
        rendererRef.current = created;
        created.setLabels(labelRefs.current);
        setState('ready');
      })
      .catch((err: unknown) => {
        console.error('Глобус недоступний, лишаємо список океанів', err);
        if (!cancelled) setState('failed');
      });

    return () => {
      cancelled = true;
      renderer?.dispose();
      rendererRef.current = null;
    };
  }, []);

  if (state === 'failed') return null;

  const hoveredOcean = oceans.find((ocean) => ocean.slug === hovered);
  const hoveredProgress = hovered ? progress.get(hovered) : undefined;

  return (
    <div ref={containerRef} className={`globe ${state === 'ready' ? 'globe--ready' : ''}`}>
      {state === 'loading' && <div className="globe__placeholder" aria-hidden="true" />}

      <div className="globe__labels">
        {oceans.map((ocean) => (
          <button
            key={ocean.slug}
            type="button"
            className="globe__label"
            data-ocean={ocean.slug}
            ref={(element) => {
              if (element) labelRefs.current.set(ocean.slug, element);
              else labelRefs.current.delete(ocean.slug);
            }}
            onMouseEnter={() => {
              rendererRef.current?.highlight(ocean.slug);
              onHover(ocean.slug);
            }}
            onMouseLeave={() => {
              rendererRef.current?.highlight(null);
              onHover(null);
            }}
            onClick={() => onSelect(ocean.slug)}
          >
            {ocean.name.replace(' океан', '')}
          </button>
        ))}
      </div>

      <div
        ref={tooltipRef}
        className={`globe__tooltip ${hoveredOcean ? 'globe__tooltip--visible' : ''}`}
        data-ocean={hoveredOcean?.slug}
        aria-hidden="true"
      >
        {hoveredOcean && (
          <>
            <strong>{hoveredOcean.name}</strong>
            <span>
              до {formatDepth(hoveredOcean.maxDepth)} · видів: {hoveredOcean.creatureCount}
            </span>
            {hoveredProgress !== undefined && (
              <span className="globe__tooltip-progress">
                досліджено {hoveredProgress} з {hoveredOcean.creatureCount}
              </span>
            )}
            <em>Клацніть, щоб пірнути</em>
          </>
        )}
      </div>
    </div>
  );
});

export default Globe;
