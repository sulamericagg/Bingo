/* CAPAS: arte de capa em public/capas/<id>.webp (1280×720; 'lobby' = fundo do menu) no lugar do desenho.
 * A foto anda devagar (aproxima e afasta), preenche a janela sem esticar e escurece embaixo para o título.
 * Enquanto não carrega (ou se faltar), fica o desenho do jogo. */
export type Showcase = (x: CanvasRenderingContext2D, w: number, h: number, t: number) => void;

/** jogos com arte em public/capas */
export const CAPAS: ReadonlySet<string> = new Set<string>([
  'lobby',
  'ouro',
  'garimpo',
  'noites',
  'jangada',
  'mundo',
  'mercadinho',
  'pink',
  'disaster',
  'volei',
  'voo',
  'anomalias',
  'montaleva',
  'cozinha',
  'tubo',
  'fabrica',
]);

export const capaUrl = (id: string): string => `capas/${id}.webp`;

export function fotoShowcase(url: string, fallback?: Showcase): Showcase {
  let img: HTMLImageElement | null = null;
  let ok = false;
  return (x, w, h, t) => {
    if (!img) {
      img = new Image();
      img.decoding = 'async';
      img.onload = () => (ok = true);
      img.src = url;
    }
    if (!ok) return fallback?.(x, w, h, t);
    const s = Math.max(w / img.width, h / img.height) * (1.06 + Math.sin(t * 0.16) * 0.05);
    const iw = img.width * s;
    const ih = img.height * s;
    x.drawImage(img, (w - iw) * (0.5 + Math.sin(t * 0.11) * 0.2), (h - ih) * 0.5, iw, ih);
    const g = x.createLinearGradient(0, h * 0.7, 0, h);
    g.addColorStop(0, 'rgba(10,4,30,0)');
    g.addColorStop(1, 'rgba(10,4,30,.45)');
    x.fillStyle = g;
    x.fillRect(0, 0, w, h);
  };
}
