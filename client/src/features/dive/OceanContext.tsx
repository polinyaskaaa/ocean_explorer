import { createContext, useContext } from 'react';
import type { OceanModel } from '../../lib/ocean';
import type { Ocean } from '../../types';

export interface CurrentOcean {
  ocean: Ocean;
  model: OceanModel;
}

export const OceanContext = createContext<CurrentOcean | null>(null);

export function useCurrentOcean(): CurrentOcean {
  const value = useContext(OceanContext);
  if (!value) throw new Error('useCurrentOcean викликано поза сторінкою занурення');
  return value;
}
