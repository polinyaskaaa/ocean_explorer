import { useMemo } from 'react';
import { useAppSelector } from '../../store/hooks';

/**
 * Скільки видів кожного океану користувач уже «закрив» квізом.
 * Порожня мапа для гостя — прогрес показуємо лише після входу.
 */
export function useOceanProgress(): Map<string, number> {
  const oceans = useAppSelector((state) => state.oceans.items);
  const user = useAppSelector((state) => state.auth.user);
  const completedIds = useAppSelector((state) => state.auth.completedCreatureIds);

  return useMemo(() => {
    const result = new Map<string, number>();
    if (!user) return result;

    const completed = new Set(completedIds);
    for (const ocean of oceans) {
      result.set(ocean.slug, ocean.creatureIds.filter((id) => completed.has(id)).length);
    }
    return result;
  }, [oceans, user, completedIds]);
}
