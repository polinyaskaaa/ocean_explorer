import { memo } from 'react';
import { getOceanProfile } from '../../lib/oceanProfiles';

const CLOUDS = [
  { top: 8, left: -10, width: 320, height: 70, duration: 150, delay: -20, opacity: 0.85 },
  { top: 20, left: 30, width: 240, height: 54, duration: 190, delay: -90, opacity: 0.7 },
  { top: 4, left: 62, width: 380, height: 82, duration: 220, delay: -140, opacity: 0.6 },
  { top: 27, left: 84, width: 200, height: 46, duration: 170, delay: -60, opacity: 0.55 },
];

const LEAPERS = [
  { left: 52, width: 108, duration: 13, delay: 0 },
  { left: 58, width: 86, duration: 13, delay: -1.1 },
  { left: 64, width: 72, duration: 13, delay: -2.2 },
];

const FLYERS = [
  { left: 4, bottom: 26, width: 74, duration: 17, delay: -3 },
  { left: 12, bottom: 12, width: 58, duration: 21, delay: -12 },
];

const GULLS = [
  { top: 22, left: 24, scale: 1, duration: 26, delay: 0 },
  { top: 15, left: 38, scale: 0.7, duration: 32, delay: -9 },
  { top: 29, left: 63, scale: 0.85, duration: 29, delay: -17 },
];

const SMOKE = Array.from({ length: 6 }, (_, i) => ({ delay: -i * 2.2, drift: 18 + (i % 3) * 10 }));

const SNOW = Array.from({ length: 40 }, (_, i) => ({
  left: (i * 37 + (i % 7) * 13) % 100,
  size: 2 + (i % 4),
  duration: 9 + ((i * 7) % 9),
  delay: -((i * 3.1) % 14),
  sway: 10 + (i % 5) * 6,
}));

const AURORA = [
  { left: -6, width: 46, hue: '#5dffb0', duration: 14, delay: 0 },
  { left: 28, width: 40, hue: '#7cf0ff', duration: 18, delay: -6 },
  { left: 58, width: 50, hue: '#a98bff', duration: 16, delay: -11 },
];

const REEF = [
  { left: 58, top: 8, width: 30, height: 18 },
  { left: 78, top: 3, width: 18, height: 12 },
  { left: 14, top: 30, width: 20, height: 14 },
];

interface Props {
  oceanSlug: string;
  oceanName: string;
}

function Landmark({ kind }: { kind: string }) {
  switch (kind) {
    case 'volcano':
      return (
        <div className="surface__volcano" aria-hidden="true">
          <div className="surface__smoke">
            {SMOKE.map((puff, index) => (
              <span
                key={index}
                style={{ animationDelay: `${puff.delay}s`, ['--drift' as string]: `${puff.drift}px` }}
              />
            ))}
          </div>
          <img src="/textures/volcano.svg" alt="" />
        </div>
      );
    case 'iceberg':
      return <img className="surface__iceberg" src="/textures/iceberg.svg" alt="" aria-hidden="true" />;
    case 'pack-ice':
      return (
        <div className="surface__pack" aria-hidden="true">
          <span className="surface__pack-row surface__pack-row--far" />
          <span className="surface__pack-row surface__pack-row--near" />
        </div>
      );
    default:
      return <img className="surface__island" src="/textures/island.svg" alt="" aria-hidden="true" />;
  }
}

function SurfaceScene({ oceanSlug, oceanName }: Props) {
  const scene = getOceanProfile(oceanSlug).surface;

  return (
    <section className="surface" data-ocean={oceanSlug}>
      <div className="surface__stage">
        <div className="surface__above">
          <div className="surface__sky" />

          {scene.aurora && (
            <div className="surface__aurora" aria-hidden="true">
              {AURORA.map((band, index) => (
                <span
                  key={index}
                  style={{
                    left: `${band.left}%`,
                    width: `${band.width}%`,
                    ['--aurora' as string]: band.hue,
                    animationDuration: `${band.duration}s`,
                    animationDelay: `${band.delay}s`,
                  }}
                />
              ))}
            </div>
          )}

          <div className="surface__sun" />

          <div className="surface__clouds" aria-hidden="true">
            {CLOUDS.map((cloud, index) => (
              <span
                key={index}
                style={{
                  top: `${cloud.top}%`,
                  left: `${cloud.left}%`,
                  width: cloud.width,
                  height: cloud.height,
                  opacity: cloud.opacity,
                  animationDuration: `${cloud.duration}s`,
                  animationDelay: `${cloud.delay}s`,
                }}
              />
            ))}
          </div>

          {scene.gulls && (
            <div className="surface__gulls" aria-hidden="true">
              {GULLS.map((gull, index) => (
                <svg
                  key={index}
                  viewBox="0 0 60 20"
                  style={{
                    top: `${gull.top}%`,
                    left: `${gull.left}%`,
                    width: 60 * gull.scale,
                    animationDuration: `${gull.duration}s`,
                    animationDelay: `${gull.delay}s`,
                  }}
                >
                  <path
                    d="M2 14C10 4 18 4 26 12c8-8 16-8 24 2"
                    fill="none"
                    stroke="rgba(38, 62, 84, 0.65)"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  />
                </svg>
              ))}
            </div>
          )}

          <Landmark kind={scene.landmark} />

          <div className="surface__sea">
            <div className="surface__glitter" />
            {scene.reef && (
              <div className="surface__reef" aria-hidden="true">
                {REEF.map((patch, index) => (
                  <span
                    key={index}
                    style={{
                      left: `${patch.left}%`,
                      top: `${patch.top}%`,
                      width: `${patch.width}%`,
                      height: `${patch.height}%`,
                    }}
                  />
                ))}
              </div>
            )}
          </div>

          {scene.whale && (
            <div className="surface__whale" aria-hidden="true">
              <img className="surface__spout" src="/textures/spout.svg" alt="" />
              <img className="surface__whale-back" src="/textures/whale-back.svg" alt="" />
            </div>
          )}

          {scene.floe && (
            <div className={`surface__floe surface__floe--${scene.floe}`} aria-hidden="true">
              <img src={scene.floe === 'penguins' ? '/textures/penguins-floe.svg' : '/textures/polar-bear.svg'} alt="" />
            </div>
          )}

          {scene.leapers && (
            <div className="surface__dolphins" aria-hidden="true">
              {LEAPERS.map((leaper, index) => {
                const timing = {
                  animationDuration: `${leaper.duration}s`,
                  animationDelay: `${leaper.delay}s`,
                };
                return (
                  <span
                    key={index}
                    className="surface__dolphin"
                    style={{ left: `${leaper.left}%`, width: leaper.width, ...timing }}
                  >
                    <img src={scene.leapers!} alt="" style={timing} />
                  </span>
                );
              })}
            </div>
          )}

          {scene.flyingFish && (
            <div className="surface__flyers" aria-hidden="true">
              {FLYERS.map((flyer, index) => {
                const timing = {
                  animationDuration: `${flyer.duration}s`,
                  animationDelay: `${flyer.delay}s`,
                };
                return (
                  <span
                    key={index}
                    className="surface__flyer"
                    style={{
                      left: `${flyer.left}%`,
                      bottom: `${flyer.bottom}%`,
                      width: flyer.width,
                      ...timing,
                    }}
                  >
                    <img src="/creatures/flying-fish.svg" alt="" style={timing} />
                  </span>
                );
              })}
            </div>
          )}

          <div className="surface__boat">
            <img src="/textures/boat.svg" alt="Дослідницький катер" />
            <span className="surface__wake" aria-hidden="true" />
          </div>

          {scene.snow && (
            <div className="surface__snow" aria-hidden="true">
              {SNOW.map((flake, index) => (
                <span
                  key={index}
                  style={{
                    left: `${flake.left}%`,
                    width: flake.size,
                    height: flake.size,
                    animationDuration: `${flake.duration}s`,
                    animationDelay: `${flake.delay}s`,
                    ['--sway' as string]: `${flake.sway}px`,
                  }}
                />
              ))}
            </div>
          )}

          <div className="surface__waterline" />
        </div>

        <div className="surface__intro">
          <p className="surface__eyebrow">{oceanName} · 0 м</p>
          <h1>Дослідження починається тут</h1>
          <p>
            Ви на палубі дослідницького катера. Гортайте вниз — і разом із камерою пірнете під
            воду, до мешканців океану на їхніх глибинах.
          </p>
          <div className="scroll-hint">
            <span>Гортайте вниз</span>
            <span className="scroll-hint__arrow" aria-hidden="true" />
          </div>
        </div>
      </div>
    </section>
  );
}

export default memo(SurfaceScene);
