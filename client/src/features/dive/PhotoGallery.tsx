import { useEffect, useState } from 'react';
import type { CreaturePhoto } from '../../types';

interface Props {
  name: string;
  photos: CreaturePhoto[];
}

/** Справжні фото виду з Wikimedia Commons — завжди з автором і ліцензією. */
export default function PhotoGallery({ name, photos }: Props) {
  const [index, setIndex] = useState(0);

  useEffect(() => setIndex(0), [photos]);

  if (photos.length === 0) {
    return (
      <section className="gallery gallery--empty" aria-label="Фото">
        <h3 className="section-label">Справжні фото</h3>
        <p>
          Вільних фотографій цього виду поки немає: його рідко вдається зняти живим, тож тут лише
          ілюстрація.
        </p>
      </section>
    );
  }

  const current = photos[Math.min(index, photos.length - 1)];

  return (
    <section className="gallery" aria-label="Фото">
      <h3 className="section-label">
        Справжні фото <span>{`${index + 1} / ${photos.length}`}</span>
      </h3>

      <figure className="gallery__main">
        <img key={current.url} src={current.url} alt={`${name}, фото ${index + 1}`} loading="lazy" />
        <figcaption>
          <span>{current.author}</span>
          <span>{current.license}</span>
          <a href={current.sourceUrl} target="_blank" rel="noreferrer noopener">
            Wikimedia Commons ↗
          </a>
        </figcaption>
      </figure>

      {photos.length > 1 && (
        <div className="gallery__thumbs" role="tablist" aria-label="Інші фото">
          {photos.map((photo, i) => (
            <button
              key={photo.url}
              type="button"
              role="tab"
              aria-selected={i === index}
              className={`gallery__thumb ${i === index ? 'gallery__thumb--active' : ''}`}
              onClick={() => setIndex(i)}
            >
              <img src={photo.url} alt="" loading="lazy" />
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
