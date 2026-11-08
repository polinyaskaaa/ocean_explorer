import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { layoutCreatures } from '../../lib/creatureLayout';
import { layerWeights } from '../../lib/ocean';
import { selectCreature } from '../../store/creaturesSlice';
import { setAbove, setDepth } from '../../store/diveSlice';
import { useAppDispatch, useAppSelector } from '../../store/hooks';
import CreatureMarker from './CreatureMarker';
import Hud from './Hud';
import OceanBackground from './OceanBackground';
import { useCurrentOcean } from './OceanContext';
import SurfaceScene from './SurfaceScene';

gsap.registerPlugin(ScrollTrigger);

const DEPTH_DISPATCH_STEP = 4;

export default function DiveScene() {
  const dispatch = useAppDispatch();
  const { ocean, model } = useCurrentOcean();
  const otherOceans = useAppSelector((state) => state.oceans.items).filter((item) => item.slug !== ocean.slug);
  const creatures = useAppSelector((state) => state.creatures.items);
  const completedIds = useAppSelector((state) => state.auth.completedCreatureIds);
  const isModalOpen = useAppSelector((state) => state.creatures.selectedId !== null);

  const rootRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const lastDispatchedDepth = useRef(0);

  const completed = useMemo(() => new Set(completedIds), [completedIds]);

  const [viewport, setViewport] = useState(() => ({ width: window.innerWidth, height: window.innerHeight }));
  useEffect(() => {
    let frame = 0;
    const onResize = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setViewport({ width: window.innerWidth, height: window.innerHeight }));
    };
    window.addEventListener('resize', onResize);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', onResize);
    };
  }, []);

  const placements = useMemo(
    () =>
      layoutCreatures(
        creatures.map((creature) => ({
          id: creature.id,
          size: creature.size,
          depthRatio: model.depthToProgress(creature.depth),
        })),
        viewport,
        model.scrollScreens,
      ),
    [creatures, model, viewport],
  );

  // Розкладка змінилася (ресайз) — тригери появи мають перерахувати свої межі.
  useEffect(() => {
    ScrollTrigger.refresh();
  }, [placements]);

  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!trackRef.current || !root) return undefined;

    const ocean = root.querySelector<HTMLElement>('.ocean')!;
    const surface = root.querySelector<HTMLElement>('.surface');

    const context = gsap.context(() => {
      const column = root.querySelector<HTMLElement>('[data-water-column]')!;
      const setColumnY = gsap.quickSetter(column, 'y', 'px');

      const toggleLayer = (className: string, active: boolean) =>
        ocean.classList.toggle(className, active);

      const written = new Map<string, number>();
      const setVar = (target: HTMLElement, name: string, value: number) => {
        const quantized = Math.round(value * 100) / 100;
        if (written.get(name) === quantized) return;
        written.set(name, quantized);
        target.style.setProperty(name, String(quantized));
      };

      const applyDepth = (depth: number) => {
        setColumnY(model.waterColumnOffset(depth, window.innerHeight));

        const weights = layerWeights(depth);
        const light = model.lightAt(depth);
        setVar(ocean, '--light', light);
        setVar(ocean, '--w-surface', weights.surface);
        setVar(ocean, '--w-shallow', weights.shallow);
        setVar(ocean, '--w-mid', weights.mid);
        setVar(ocean, '--w-deep', weights.deep);

        toggleLayer('ocean--sunlit', light > 0.02);
        toggleLayer('ocean--surface', weights.surface > 0.02);
        toggleLayer('ocean--populated', weights.shallow > 0.02 || weights.mid > 0.02);
        toggleLayer('ocean--abyssal', weights.deep > 0.02);

        if (Math.abs(depth - lastDispatchedDepth.current) >= DEPTH_DISPATCH_STEP) {
          lastDispatchedDepth.current = depth;
          dispatch(setDepth(depth));
        }
      };

      const depthTrigger = ScrollTrigger.create({
        trigger: trackRef.current,
        start: 'top top',
        end: 'bottom bottom',
        scrub: true,
        onUpdate: (self) => applyDepth(model.progressToDepth(self.progress)),
      });

      let wasAbove = true;
      if (surface) {
        const surfaceTrigger = ScrollTrigger.create({
          trigger: surface,
          start: 'top top',
          end: 'bottom bottom',
          scrub: true,
          onUpdate: (self) => applyDescent(self.progress),
        });
        applyDescent(surfaceTrigger.progress);
      }

      function applyDescent(progress: number) {
        if (surface) setVar(surface, '--descent', progress);

        const above = progress < 0.9;
        if (above !== wasAbove) {
          wasAbove = above;
          dispatch(setAbove(above));
        }
      }

      gsap.utils.toArray<HTMLElement>('.creature').forEach((element) => {
        gsap.fromTo(
          element,
          { opacity: 0, y: 34, scale: 0.95 },
          {
            opacity: 1,
            y: 0,
            scale: 1,
            duration: 1.5,
            ease: 'power3.out',
            scrollTrigger: {
              trigger: element,
              start: 'top 88%',
              end: 'bottom 12%',
              toggleActions: 'play reverse play reverse',
              onToggle: (self) => element.classList.toggle('creature--onscreen', self.isActive),
            },
          },
        );
      });

      applyDepth(model.progressToDepth(depthTrigger.progress));
    }, rootRef);

    return () => context.revert();
  }, [dispatch, creatures, model]);

  return (
    <div ref={rootRef} className={`dive ${isModalOpen ? 'dive--paused' : ''}`}>
      <OceanBackground />

      <Hud />

      <SurfaceScene oceanSlug={ocean.slug} oceanName={ocean.name} />

      <div ref={trackRef} className="dive__track" style={{ height: `${model.scrollScreens * 100}vh` }}>
        {creatures.map((creature, index) => (
          <CreatureMarker
            key={creature.id}
            creature={creature}
            index={index}
            placement={placements.get(creature.id)!}
            completed={completed.has(creature.id)}
            onSelect={() => dispatch(selectCreature(creature.id))}
          />
        ))}

        <div className="dive__floor">
          <div className="ocean-haze" aria-hidden="true" />
          <div className="ocean-floor" aria-hidden="true" />
          <div className="dive__floor-text">
            <h2>Дно досягнуто</h2>
            <p className="muted">
              Ви опустилися на {model.maxDepth.toLocaleString('uk-UA')} метрів — до найглибшої точки
              океану: {ocean.deepestPoint}.
            </p>
            {otherOceans.length > 0 && (
              <nav className="dive__floor-oceans" aria-label="Інші океани">
                <span className="dive__floor-hint">Пірнути в інший океан</span>
                <div className="dive__floor-links">
                  {otherOceans.map((item) => (
                    <Link key={item.slug} to={`/ocean/${item.slug}`} className="btn btn--ghost btn--sm">
                      {item.name}
                    </Link>
                  ))}
                </div>
                <Link to="/" className="btn btn--sm dive__floor-globe">
                  Повернутися до глобуса
                </Link>
              </nav>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
