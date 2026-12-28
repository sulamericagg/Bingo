/**
 * Queda Giratória — cores das zonas (a cada ZONA anéis o tubo e o céu mudam, aos poucos).
 * Nenhuma zona usa vermelho nem verde vivo: vermelho listrado é sempre parede e verde é sempre caminho.
 */
import { t } from '../../i18n';

export interface Zone {
  key: string;
  name: () => string;
  /** faixas do tubo */
  a: string;
  b: string;
  /** céu: alto, horizonte, mar lá embaixo */
  alto: string;
  hor: string;
  mar: string;
  /** luz no fim do tubo (névoa) */
  luz: string;
  sol: string;
}

export const ZONES: Zone[] = [
  { key: 'caramel', name: () => t('tubo.zone.caramel', 'Pôr do Sol de Caramelo'), a: '#f2860a', b: '#ffc022', alto: '#1a6fd6', hor: '#f3c890', mar: '#1f7fae', luz: '#ffd694', sol: '#fff0cf' },
  { key: 'mint', name: () => t('tubo.zone.mint', 'Lagoa de Hortelã'), a: '#0a7f9c', b: '#4fcfcb', alto: '#1560c8', hor: '#a5dcf2', mar: '#0c8f9a', luz: '#9fe4e6', sol: '#fff8e8' },
  { key: 'grape', name: () => t('tubo.zone.grape', 'Nuvem de Uva'), a: '#6f3fd0', b: '#bd82f0', alto: '#3b34a8', hor: '#ffc2e6', mar: '#3c3f9c', luz: '#d5b2f8', sol: '#ffe6f4' },
  { key: 'peach', name: () => t('tubo.zone.peach', 'Pêssego ao Anoitecer'), a: '#3d3f96', b: '#ff9f68', alto: '#1a1d5c', hor: '#ff9c66', mar: '#2a2c66', luz: '#ffb084', sol: '#ffcf9e' },
  { key: 'lemon', name: () => t('tubo.zone.lemon', 'Limonada Gelada'), a: '#f2c800', b: '#fff08a', alto: '#1a84e0', hor: '#cfeaf0', mar: '#25a0b4', luz: '#fbf0a8', sol: '#fffbe6' },
];
