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
  { key: 'caramel', name: () => t('tubo.zone.caramel', 'Pôr do Sol de Caramelo'), a: '#f59a16', b: '#ffd55e', alto: '#2f86df', hor: '#ffe0b0', mar: '#1f7fae', luz: '#ffe3b4', sol: '#fff0cf' },
  { key: 'mint', name: () => t('tubo.zone.mint', 'Lagoa de Hortelã'), a: '#0f8fa8', b: '#9fe6e0', alto: '#1c6fd0', hor: '#c8f2ff', mar: '#0c8f9a', luz: '#c6f3f2', sol: '#fff8e8' },
  { key: 'grape', name: () => t('tubo.zone.grape', 'Nuvem de Uva'), a: '#6f3fd0', b: '#d5a8f7', alto: '#3b34a8', hor: '#ffc2e6', mar: '#3c3f9c', luz: '#e6cbff', sol: '#ffe6f4' },
  { key: 'peach', name: () => t('tubo.zone.peach', 'Pêssego ao Anoitecer'), a: '#3d3f96', b: '#ffbe93', alto: '#1a1d5c', hor: '#ff9c66', mar: '#2a2c66', luz: '#ffc49c', sol: '#ffcf9e' },
  { key: 'lemon', name: () => t('tubo.zone.lemon', 'Limonada Gelada'), a: '#f2c800', b: '#fdf7d2', alto: '#2a9aec', hor: '#f2fbe6', mar: '#25a0b4', luz: '#fbf9d8', sol: '#fffbe6' },
];
