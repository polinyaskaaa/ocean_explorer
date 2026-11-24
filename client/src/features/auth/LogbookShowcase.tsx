import { useEffect, useState } from 'react';
import { creaturesApi } from '../../api/endpoints';
import { formatDepth } from '../../lib/ocean';
import type { Creature } from '../../types';

const ROTATE_MS = 7000;

function firstSentence(text: string) {
  const match = text.match(/^.+?[.!?](\s|$)/);
  return (match ? match[0] : text).trim();
}

function shuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/** «Із журналу занурень»: справжнє фото випадкового мешканця, що змінюється само. */
export default function LogbookShowcase() {
  const [creatures, setCreatures] = useState<Creature[]>([]);
  const [index, setIndex] = useState(0);

  useEffect(() => {
    let cancelled = false;
    creaturesApi
      .all()
      .then(({ creatures: items }) => {
        if (!cancelled) setCreatures(shuffle(items.filter((item) => item.photos.length > 0)));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (creatures.length < 2) return undefined;
    const timer = window.setInterval(() => setIndex((i) => (i + 1) % creatures.length), ROTATE_MS);
    return () => window.clearInterval(timer);
  }, [creatures.length]);

  const creature = creatures[index];
  if (!creature) return <div className="logbook logbook--empty" aria-hidden="true" />;

  const photo = creature.photos[0];
  const entry = String(index + 1).padStart(3, '0');

  return (
    <figure className="logbook" aria-label={`Із журналу занурень: ${creature.name}`}>
      <p className="eyebrow">
        Із журналу занурень <span>запис {entry}</span>
      </p>

      <div className="logbook__photo frame">
        <img key={photo.url} src={photo.url} alt={creature.name} />
        <span className="logbook__depth">{formatDepth(creature.depth)}</span>
      </div>

      <figcaption key={creature.id} className="logbook__caption">
        <h2>{creature.name}</h2>
        {creature.latinName && <p className="logbook__latin">{creature.latinName}</p>}
        <p className="logbook__fact">{firstSentence(creature.description)}</p>
        <p className="logbook__credit">
          Фото: {photo.author} · {photo.license}
        </p>
      </figcaption>

      {creatures.length > 1 && (
        <span
          key={`timer-${creature.id}`}
          className="logbook__timer"
          style={{ animationDuration: `${ROTATE_MS}ms` }}
          aria-hidden="true"
        />
      )}
    </figure>
  );
}
