/**
 * Queda Giratória — os 10 biomas. Cada um tem parede, céu, luz, água, peças e bicho próprios (material.ts, enfeites.ts).
 * A posição na lista é o número do desenho no shader (parede() e ceu() em material.ts).
 * Em todos vale a mesma regra: vermelho listrado é parede, verde vivo é caminho. Por isso nenhum bioma usa os dois.
 */
import { t } from '../../i18n';

export interface Zone {
  key: string;
  name: () => string;
  /** cores da parede do tubo */
  a: string;
  b: string;
  /** lá fora: alto, horizonte, chão/mar */
  alto: string;
  hor: string;
  mar: string;
  /** luz no fim do tubo (névoa) */
  luz: string;
  sol: string;
  /** força do sol e da luz geral */
  fs: number;
  fl: number;
  /** o que corre no fundo do tubo, e quanto brilha sozinho */
  agua: string;
  ab: number;
}

const z = (key: string, name: () => string, a: string, b: string, alto: string, hor: string, mar: string, luz: string, sol: string, fs: number, fl: number, agua: string, ab: number): Zone => ({ key, name, a, b, alto, hor, mar, luz, sol, fs, fl, agua, ab });

export const ZONES: Zone[] = [
  z('caramel', () => t('tubo.zone.caramel', 'Caramelo'), '#f2860a', '#ffc022', '#1a6fd6', '#f3c890', '#1f7fae', '#ffd694', '#fff0cf', 1, 1, '#0a5f94', 0.12),
  z('lagoon', () => t('tubo.zone.lagoon', 'Lagoa'), '#0a7f9c', '#4fcfcb', '#1560c8', '#a5dcf2', '#0c8f9a', '#9fe4e6', '#fff8e8', 1, 1, '#0a5fa8', 0.12),
  z('jungle', () => t('tubo.zone.jungle', 'Selva'), '#a8742a', '#d9b45a', '#3f7f86', '#e6dfa0', '#1d3a24', '#c9c98a', '#fff0b8', 0.9, 0.95, '#2a6e6a', 0.08),
  z('candy', () => t('tubo.zone.candy', 'Doces'), '#c98af0', '#fff1dc', '#6a8df0', '#ffd0ea', '#b88ae0', '#f6d4f4', '#fff2fa', 1, 1, '#5a2c14', 0.02),
  z('ice', () => t('tubo.zone.ice', 'Gelo'), '#5fa8e0', '#cfeefc', '#16357e', '#b6dcf4', '#dcecf6', '#cfe8f8', '#f4fbff', 0.9, 1, '#1766b0', 0.1),
  z('city', () => t('tubo.zone.city', 'Cidade à Noite'), '#1c2750', '#2b3b72', '#070b26', '#3a3f86', '#0a0e26', '#2a3272', '#b9c8ff', 0.5, 0.85, '#123a7a', 0.16),
  z('sea', () => t('tubo.zone.sea', 'Fundo do Mar'), '#0c4f86', '#2f9bc0', '#1a8cc4', '#0b4f86', '#0a2f56', '#0f5f96', '#c8f4ff', 0.8, 0.95, '#0a3f78', 0.12),
  z('volcano', () => t('tubo.zone.volcano', 'Vulcão'), '#2c211f', '#4a3630', '#1c0f16', '#b0501a', '#2a1210', '#6e3014', '#ffd09a', 0.6, 0.85, '#ff8a10', 0.75),
  z('crystal', () => t('tubo.zone.crystal', 'Cristais'), '#40307c', '#6f58c0', '#1a1040', '#4a2f8c', '#150c34', '#4a3494', '#d8ccff', 0.6, 0.9, '#1c78b8', 0.3),
  z('space', () => t('tubo.zone.space', 'Espaço'), '#8d99b4', '#dfe6f2', '#04040f', '#1c1a4a', '#070718', '#1d2150', '#ffffff', 0.9, 0.85, '#3a3fc8', 0.3),
];

/** ordem dos biomas: a 1ª volta segue a lista a partir de `de`; as outras são sorteadas, sem repetir vizinhos */
export function ordemDosBiomas(de: number, rnd: () => number): (n: number) => number {
  const N = ZONES.length;
  const l = Array.from({ length: N }, (_, i) => (de + i) % N);
  return (n) => {
    while (l.length <= n) {
      const v = Array.from({ length: N }, (_, i) => i);
      for (let i = N - 1; i > 0; i--) {
        const j = Math.floor(rnd() * (i + 1));
        [v[i], v[j]] = [v[j], v[i]];
      }
      if (v[0] === l[l.length - 1]) v.push(v.shift()!);
      l.push(...v);
    }
    return l[n];
  };
}
