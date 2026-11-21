import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import type { Ocean } from '../../types';
import { GlobeRenderer } from './GlobeRenderer';

export interface GlobeHandle {
  diveInto(slug: string): Promise<void>;
  /** Скільки пікселів праворуч і знизу закриває панель — глобус центрується у вільній частині. */
  setInset(right: number, bottom: number): void;
}

interface Props {
  oceans: Ocean[];
  selected: string | null;
  onSelect(slug: string): void;
  onFail(): void;
}

const Globe = forwardRef<GlobeHandle, Props>(function Globe({ oceans, selected, onSelect, onFail }, ref) {
  const containerRef = useRef<HTMLDivElement>(null);
  const labelRefs = useRef(new Map<string, HTMLElement>());
  const rendererRef = useRef<GlobeRenderer | null>(null);
  const callbacksRef = useRef({ onSelect, onFail });
  callbacksRef.current = { onSelect, onFail };

  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');

  useImperativeHandle(ref, () => ({
    diveInto: (slug) => rendererRef.current?.diveInto(slug) ?? Promise.resolve(),
    setInset: (right, bottom) => rendererRef.current?.setInset(right, bottom),
  }));

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;

    let cancelled = false;
    let renderer: GlobeRenderer | null = null;

    GlobeRenderer.create(container, {
      onHover: () => undefined,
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
        if (!cancelled) {
          setState('failed');
          callbacksRef.current.onFail();
        }
      });

    return () => {
      cancelled = true;
      renderer?.dispose();
      rendererRef.current = null;
    };
  }, []);

  useEffect(() => {
    rendererRef.current?.select(selected);
  }, [selected, state]);

  if (state === 'failed') return null;

  const selectedOcean = oceans.find((ocean) => ocean.slug === selected);

  return (
    <div ref={containerRef} className={`globe ${state === 'ready' ? 'globe--ready' : ''}`}>
      {state === 'loading' && <div className="globe__placeholder" aria-hidden="true" />}

      <div className="globe__labels" aria-hidden="true">
        {selectedOcean && (
          <span
            key={selectedOcean.slug}
            className="globe__label"
            data-ocean={selectedOcean.slug}
            ref={(element) => {
              if (element) labelRefs.current.set(selectedOcean.slug, element);
              else labelRefs.current.delete(selectedOcean.slug);
            }}
          >
            {selectedOcean.name}
          </span>
        )}
      </div>
    </div>
  );
});

export default Globe;
