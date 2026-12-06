import type { DriverType } from './types';

export const OFFICIAL_DGP_EMBLEM_URL = '/assets/aistudio/image_057add12.png';

export interface DriverVisualInfo {
  src: string | null;
  label: string;
  badge: string;
}

export function getDriverVisualInfo(
  driver: DriverType | 'Sem Driver',
  isTransformed: boolean,
  customDriverImageUrl?: string,
): DriverVisualInfo {
  if (customDriverImageUrl && customDriverImageUrl.trim()) {
    return {
      src: customDriverImageUrl.trim(),
      label: driver,
      badge: isTransformed ? 'ATIVO' : 'BASE',
    };
  }
  if (driver === 'Sem Driver') {
    return {
      src: null,
      label: 'Sem Driver',
      badge: 'CIVIL',
    };
  }
  return {
    src: null,
    label: driver,
    badge: isTransformed ? 'ATIVO' : 'BASE',
  };
}
