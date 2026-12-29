/* ============================================================
 *  OURO TRUCK — LOGOTIPO MONTADO: a pessoa escolhe a FORMA, o ESTILO do aro, o DESENHO (ou até 3 letras) e a 2ª COR.
 *  Tudo vira um texto curto guardado no mesmo campo do save (`firm.logo`):
 *      'estrela'                         logotipo simples de sempre (save antigo continua igual)
 *      'm1.escudo.faixa.touro.f1ede2'    montado: versão . forma . estilo . desenho . 2ª cor
 *      'm1.roda.duplo.=TR.f0b323'        montado com letras (depois do =)
 *  REGRA (docs/SAVES.md): nome de forma, estilo e desenho que já saiu na loja nunca muda nem some; só entra nome novo.
 * ============================================================ */

/** caixa de 48×48, centro em 24,24: contorno de fora e o de dentro (o do aro) saem do mesmo desenho, encolhido */
const pol = (n: number, r: number, a0 = 0, r2 = r): string =>
  'M' + Array.from({ length: n }, (_, i) => {
    const a = a0 + (i * Math.PI * 2) / n;
    const q = i % 2 ? r2 : r;
    return `${(24 + Math.sin(a) * q).toFixed(2)} ${(24 - Math.cos(a) * q).toFixed(2)}`;
  }).join('L') + 'z';
/** roda dentada: k dentes de lado reto */
const dentes = (k: number, r: number, r2: number): string => {
  const p: string[] = [];
  for (let i = 0; i < k; i++)
    for (const [f, q] of [[-0.3, r2], [-0.2, r], [0.2, r], [0.3, r2]] as const) {
      const a = ((i + f) * Math.PI * 2) / k;
      p.push(`${(24 + Math.sin(a) * q).toFixed(2)} ${(24 - Math.cos(a) * q).toFixed(2)}`);
    }
  return `M${p.join('L')}z`;
};
export const FORMAS: Record<string, string> = {
  roda: 'M.5 24a23.5 23.5 0 1 1 47 0a23.5 23.5 0 1 1-47 0z',
  escudo: 'M24 .8 44.500 6.500V23c0 12.300-8.200 20.500-20.500 24.500C11.700 43.500 3.500 35.300 3.500 23V6.500z',
  quadro: 'M10 1.500h28a8.500 8.500 0 0 1 8.500 8.500v28a8.500 8.500 0 0 1-8.500 8.500H10A8.500 8.500 0 0 1 1.500 38V10A8.500 8.500 0 0 1 10 1.500z',
  seis: pol(6, 23.5),
  oito: pol(8, 23.8, Math.PI / 8),
  losango: 'M24 .5c1.200 0 2.200.4 3 1.200L46.300 21a4.200 4.200 0 0 1 0 6L27 46.300a4.200 4.200 0 0 1-6 0L1.700 27a4.200 4.200 0 0 1 0-6L21 1.700C21.800.9 22.800.5 24 .5z',
  engrenagem: dentes(12, 23.6, 20.4),
  selo: pol(36, 23.6, 0, 21.4),
  brasao: 'M4 3.500c7 0 13-.8 20-3 7 2.200 13 3 20 3V27c0 9.500-9 16-20 20.500C13 43 4 36.500 4 27z',
  gota: 'M24 .5C35 10 43.500 18.500 43.500 28.500a19.500 19 0 0 1-39 0C4.500 18.500 13 10 24 .5z',
};
export const ESTILOS = ['fino', 'liso', 'duplo', 'grosso', 'pontos', 'faixa', 'meio', 'chao', 'raios', 'cruz'] as const;

const C = (x: number, y: number, r: number, furo = false): string => `M${x - r} ${y}a${r} ${r} 0 1 ${furo ? 0 : 1} ${2 * r} 0a${r} ${r} 0 1 ${furo ? 0 : 1} ${-2 * r} 0z`;
/** desenhos novos (24×24), cheios, feitos por nós; os 16 de sempre ficam em firm.ts */
export const DESENHOS: Record<string, string> = {
  caminhao: `M1 6h13.500v10.500H1zM15.500 9h4l3 3.800v3.700h-7zM17 10.400v2.600h3.900l-2-2.600z${C(5.5, 18, 2.4)}${C(18.5, 18, 2.4)}${C(5.5, 18, 0.9, true)}${C(18.5, 18, 0.9, true)}`,
  frente: `M6 3.500h12l1.500 6.500V19h-15v-9zM7.400 5.300 6.400 10h11.200l-1-4.700zM7 12.600v2.200h2.600v-2.200zM14.400 12.600v2.200H17v-2.200zM10.400 12.600v3.600h3.200v-3.600zM5 19.800h3.300v2H5zM15.700 19.800H19v2h-3.300zM2.300 8h1.500v4.500H2.300zM20.200 8h1.500v4.500h-1.500z`,
  pneu: `${C(12, 12, 10.5)}${C(12, 12, 6.2, true)}${C(12, 12, 4.8)}${C(12, 9.2, 0.8, true)}${C(12, 14.8, 0.8, true)}${C(9.2, 12, 0.8, true)}${C(14.8, 12, 0.8, true)}`,
  pistao: 'M6 2.500h12v2H6zM6 5.500h12v1.700H6zM6 8.200h12v3.800l-2.500 1H14v4.200a3.300 3.300 0 1 1-4 0V13H8.500L6 12zM12 18.400a1.400 1.400 0 1 0 0 2.800 1.400 1.400 0 0 0 0-2.800z',
  chave: 'M21.300 6.200a5.700 5.700 0 0 1-7.500 6.900l-7.500 7.500a2.300 2.300 0 0 1-3.300-3.300l7.500-7.500a5.700 5.700 0 0 1 6.900-7.500l-3.300 3.300.7 2.900 2.900.7z',
  porca: 'M12 1.500 21.100 6.750v10.500L12 22.500 2.900 17.250V6.750zM12 7.600a4.400 4.400 0 1 0 0 8.800 4.400 4.400 0 0 0 0-8.800z',
  corrente: 'M3 9.500A4.500 4.500 0 0 1 7.500 5h4A4.500 4.500 0 0 1 16 9.500h-2.400a2.100 2.100 0 0 0-2.100-2.100h-4a2.100 2.100 0 0 0 0 4.200H9V14H7.500A4.500 4.500 0 0 1 3 9.500zM8 14.500h2.400c0 1.200.9 2.100 2.100 2.100h4a2.100 2.100 0 0 0 0-4.200H15V10h1.500a4.500 4.500 0 0 1 0 9h-4A4.500 4.500 0 0 1 8 14.500z',
  caixa: 'M12 1.800 21.500 6.300 12 10.800 2.500 6.300zM2 8.100l9.200 4.300v9.800L2 17.900zM22 8.100l-9.200 4.300v9.800l9.200-4.300z',
  bomba: 'M4 3h10v18H4zM6 5.200v5h6v-5zM2.500 21.500h13v1.300h-13zM15.500 6.500l1.300-1.200 3.400 3.300v8.900a2.200 2.200 0 0 1-4.400 0V14h1.700v3.500a.5.500 0 0 0 1 0v-6h-1.700V8.700z',
  gota: 'M12 1.500c4 5 7 8.500 7 13a7 7 0 0 1-14 0c0-4.500 3-8 7-13zM8 14.500a4 4 0 0 0 4 4v-1.600a2.400 2.400 0 0 1-2.400-2.400z',
  seta: 'M12 2 21 11h-5.200v10.500H8.200V11H3z',
  duplaseta: 'M2 4h6l7 8-7 8H2l7-8zM10.500 4h5.300l6.700 8-6.700 8h-5.300l7-8z',
  asa: 'M1 6.500c7 0 13 .5 18-3.500 3 4.500-1 8.500-5.500 9.200 1.500.3 3 .1 4.200-.4-1 3-4 4.400-7.200 4.100 1 .7 2 .9 3 .8-1.800 2.700-6 3-8.500.3C3 15 2 11 1 6.500z',
  lua: 'M15.500 2A10.200 10.200 0 1 0 22 15.700 8.600 8.600 0 0 1 15.500 2z',
  cometa: 'M16 5.200l1.300 3.300 3.500.2-2.700 2.200.9 3.400L16 12.400l-3 1.900.9-3.400-2.700-2.200 3.500-.2zM9.800 11.600l1.500 1.300L3 21.500l-1-1zM7.500 8.800l1.600 1L1.500 15l-.7-.9zM12.800 15.300l1 1.500L9 22.500l-1-.7z',
  diamante: 'M6.500 3.500h11L22.500 9.500 12 21.500 1.500 9.500zM7.300 5.200 5 8.400h3.300zM10 8.400h4L12 5.600zM16.700 5.200l-1 3.200H19zM8.500 10.200 12 18.300l3.500-8.100z',
  coracao: 'M12 21.300C5 16 1.500 12.300 1.500 8.100A5.400 5.400 0 0 1 12 6a5.400 5.400 0 0 1 10.500 2.100c0 4.200-3.500 7.900-10.500 13.200z',
  trevo: `${C(12, 6.8, 4.3)}${C(7, 13, 4.3)}${C(17, 13, 4.3)}M11 12h2c0 4 .8 7 2.500 10h-7C10.200 19 11 16 11 12z`,
  flor: `${C(12, 6, 3.6)}${C(17.700, 10.200, 3.6)}${C(15.500, 17, 3.6)}${C(8.500, 17, 3.6)}${C(6.300, 10.200, 3.6)}${C(12, 12, 2.5, true)}`,
  trigo: 'M11.200 22.500V9h1.600v13.500zM12 1.500c1.800 1.800 1.800 4 0 6-1.800-2-1.800-4.200 0-6zM10.800 12.500C7.500 12.500 6 10.800 6 8c3.200 0 4.800 1.700 4.800 4.500zM13.200 12.500c3.300 0 4.800-1.700 4.800-4.500-3.200 0-4.800 1.700-4.800 4.500zM10.800 17.500C7.500 17.500 6 15.800 6 13c3.200 0 4.800 1.700 4.800 4.500zM13.200 17.500c3.300 0 4.800-1.700 4.800-4.500-3.200 0-4.800 1.700-4.800 4.500z',
  coqueiro: 'M12.500 9c2-3 6-3.500 9-1-3-.5-5 .2-6.500 1.700 2.800.3 4.800 2.200 5 5.300-1.700-2.300-4-3.500-6.500-3.700.8 3.700.6 7.700-.5 11.200h-3c1.200-3.800 1.500-7.500.8-11C8.500 12 6 13.500 4.500 16c0-3 1.700-5.200 4.500-5.900C7 9 4.800 8.800 2.500 9.500 5 6.700 9 6.500 11.300 8.500 10.500 6 8.500 4.500 6.500 4c3.300-.5 5.500 1.500 6 5z',
  cacto: 'M9.500 22.500V17H7.700A4.200 4.200 0 0 1 3.500 12.800V9.500a1.500 1.500 0 0 1 3 0v3.300c0 .7.5 1.200 1.200 1.200h1.800V4a2.500 2.500 0 0 1 5 0v7h1.800c.7 0 1.200-.5 1.200-1.200V7a1.500 1.500 0 0 1 3 0v2.800A4.200 4.200 0 0 1 16.300 14h-1.800v8.500z',
  onda: 'M1 9.500c3.500-5 7.500-5 11 0 2.500 3.500 5.500 3.500 8 0L23 11.500c-4 5.500-9 5.500-13 .3-2-2.700-4-2.700-6 0zM1 16.500c3.500-5 7.500-5 11 0 2.500 3.500 5.500 3.500 8 0l3 2c-4 5.500-9 5.500-13 .3-2-2.700-4-2.700-6 0z',
  peixe: `M1.500 12c3-5 7.500-6.500 12-5 2 .7 3.500 2 4.800 3.500L22.500 7v10l-4.200-3.500c-1.300 1.500-2.800 2.800-4.800 3.500-4.500 1.500-9 0-12-5z${C(6.8, 10.8, 1.1, true)}`,
  pata: `${C(5, 9.500, 2.3)}${C(9.500, 5.300, 2.4)}${C(14.500, 5.300, 2.4)}${C(19, 9.500, 2.3)}M12 10.500c3 0 6.500 4.300 6.500 7.500 0 2-1.500 3.200-3.300 3-1.200-.1-2-.6-3.200-.6s-2 .5-3.200.6c-1.800.2-3.300-1-3.300-3 0-3.200 3.500-7.500 6.500-7.500z`,
  cavalo: 'M8 22.500c-.5-4.500 1.200-7.200 4-9.500-2 .3-3.500 1.300-5 2.700L4.300 13.500C5.500 9 7.500 5.500 11 4l.3-2.500L13.500 4c5 1.200 7.500 5.300 7.500 10.500 0 3-.6 5.500-1.500 8zM11.200 7.600a1 1 0 1 0 0 2 1 1 0 0 0 0-2z',
  galo: 'M4 6.500 6.500 5.500C6.300 4 7 2.800 8 2c.2.9.7 1.300 1.300 1.500C10 2.500 11 2 12 2.200c-.3 1-.1 1.800.5 2.500 1.300 2 1.700 4 3.200 4.300 2.300.4 3.300-2.500 2.800-6 3.500 3.500 4 8.500 2 12.200-1.300 2.500-3.500 3.800-5.500 4.200v2.100h2v1.300H10v-1.300h2v-2.100c-3.500-.7-5.700-3.700-5.700-7.500 0-1.600.3-2.900.4-4.200z',
  abelha: 'M12 9.500c-1.500-4-5-6.500-8.500-5.500-2 3.500 1 7.500 6 8zM12 9.500c1.500-4 5-6.500 8.500-5.500 2 3.500-1 7.500-6 8zM8 12.500h8v1.800H8zM7.800 15.500h8.400v1.800H7.800zM8.800 18.500h6.400c-.7 2-1.800 3.500-3.200 4-1.400-.5-2.500-2-3.200-4zM10 6.500a2 2 0 0 1 4 0c0 1-.9 2-2 2s-2-1-2-2z',
  violao: 'M20.500 1.500l2 2-2 2-1-.3-5.300 5.300c1 1.500.8 3-.3 4-.8.800-1 1.500-1 2.700 0 3-2.300 5.300-5.300 5.300a6 6 0 0 1-6.100-6.100c0-3 2.300-5.300 5.300-5.300 1.200 0 1.900-.2 2.700-1 1-1.100 2.500-1.300 4-.3l5.300-5.300-.3-1zM8.700 13a2.300 2.300 0 1 0 0 4.600 2.300 2.300 0 0 0 0-4.600z',
  chapeu: 'M1 14.500c2.500 1.500 4 1.500 5.500 1L8 7c.4-2 2-2.500 4-1.300C14 4.500 15.600 5 16 7l1.500 8.500c1.500.5 3 .5 5.500-1-1.500 4-6 5.500-11 5.500S2.500 18.500 1 14.500z',
  bota: 'M7 2h8v10.500l6 2.800c1 .5 1.500 1.400 1.500 2.700H12l-1.500-1.500V18H7zM7 19.200h3.500v2.300H7zM12.500 19.200h10v1.600h-10z',
  ferramentas: 'M3.500 2 7 3.500l1.200 3 5 5-2 2-5-5-3-1.200L1.700 4zM15 13l6.500 6.500a1.900 1.900 0 0 1-2.700 2.700L12.300 15.700zM21.500 5.500l-3.300 3.300-2.500-.5-.5-2.500L18.500 2.500a5 5 0 0 0-6.300 6.300L2.500 18.500a2.100 2.100 0 0 0 3 3l9.700-9.700a5 5 0 0 0 6.300-6.300z',
  martelo: 'M4 4.500h11.500c3 0 5 1.500 6 4h-6V11H12v11.500H8.500V11H4z',
  farol: 'M9 2h6v3H9zM8 6h8l.6 3H7.400zM7.300 10h9.400l1.600 9H5.700zM4 20h16v2H4zM16.800 6.200 23 4v4.500l-5.800-.8zM7.200 6.200 1 4v4.500l5.800-.8z',
  ponte: 'M1 8h22v3h-1.500v9h-3v-3a6.500 6.500 0 0 0-13 0v3h-3v-9H1zM3 4.500h1.800V8H3zM8 4.500h1.800V8H8zM14.200 4.500H16V8h-1.800zM19.200 4.500H21V8h-1.800z',
  igreja: 'M11.200 1h1.600v1.700h1.700v1.500h-1.700V6L17 9.500V13l5 3v6.500h-7.500V18a2.500 2.500 0 0 0-5 0v4.500H2V16l5-3V9.500L11.200 6V4.200H9.500V2.700h1.700zM12 9.300a1.500 1.500 0 1 0 0 3 1.500 1.500 0 0 0 0-3z',
  cidade: 'M2 9h6v13.500H2zM9 2h7v20.500H9zM17 7h5v15.500h-5zM3.700 11v2h2.600v-2zM3.700 15v2h2.600v-2zM10.700 4.500v2h3.600v-2zM10.700 8.500v2h3.600v-2zM10.700 12.500v2h3.600v-2zM18.500 9.500v2h2v-2zM18.500 13.500v2h2v-2z',
  bandeira: 'M3 1.500h2v21H3zM6 3c4-2 7 2 15 0-1.500 2.500-1.500 6 0 9-8 2-11-2-15 0z',
  xadrez: 'M3 3h4.500v4.500H3zM12 3h4.500v4.500H12zM7.500 7.500H12V12H7.500zM16.500 7.500H21V12h-4.500zM3 12h4.500v4.500H3zM12 12h4.500v4.500H12zM7.500 16.500H12V21H7.500zM16.500 16.500H21V21h-4.500z',
  louros: 'M11 21.500C5.500 20.500 2 16.500 2 11c0-2.500.6-4.700 2-7 .3 1.300.9 2.200 1.900 3-.6.7-1 1.700-1 2.800 1-.6 2-.7 3-.3-.5 1.500-1.300 2.300-2.500 2.700.4 1 .9 1.800 1.700 2.500.6-1 1.500-1.600 2.600-1.700.1 1.500-.4 2.600-1.300 3.400.9.700 1.700 1.100 2.600 1.400zM13 21.500c5.500-1 9-5 9-10.500 0-2.500-.6-4.700-2-7-.3 1.300-.9 2.200-1.900 3 .6.700 1 1.700 1 2.800-1-.6-2-.7-3-.3.500 1.500 1.300 2.300 2.500 2.700-.4 1-.9 1.800-1.700 2.500-.6-1-1.500-1.600-2.600-1.700-.1 1.500.4 2.600 1.300 3.400-.9.700-1.700 1.100-2.600 1.400z',
  alvo: `${C(12, 12, 10.5)}${C(12, 12, 8, true)}${C(12, 12, 5.6)}${C(12, 12, 3.2, true)}${C(12, 12, 1.4)}`,
  tornado: 'M2 3h20l-2 3H3.500zM4.500 7.300h15L18 10H6.500zM8 11.300h9.500l-1.500 2.500H9.500zM10.500 15h5l-1 2.300h-3zM12 18.500h2.300l-2.800 4.200z',
  mapa: `M12 1.500a7.500 7.500 0 0 1 7.500 7.500c0 5-4.500 9.500-7.500 13.500C9 18.500 4.500 14 4.500 9A7.500 7.500 0 0 1 12 1.500z${C(12, 9, 3, true)}`,
};

export interface Marca {
  forma: string;
  estilo: string;
  /** nome do desenho, ou '=' seguido de até 3 letras */
  desenho: string;
  /** 2ª cor, '#rrggbb' */
  cor2: string;
}
export const letras = (s: string): string => [...s.normalize('NFC').toLocaleUpperCase('pt-BR').replace(/[^\p{L}\p{N}]/gu, '')].slice(0, 3).join('');
export const junta = (m: Marca): string => `m1.${m.forma}.${m.estilo}.${m.desenho}.${m.cor2.slice(1).toLowerCase()}`;
/** lê o texto do save; nulo quando não é um logotipo montado ou alguma parte não existe nesta versão */
export function abre(id: string, tem: (desenho: string) => boolean): Marca | null {
  const p = id.split('.');
  if (p.length !== 5 || p[0] !== 'm1' || !Object.hasOwn(FORMAS, p[1]) || !(ESTILOS as readonly string[]).includes(p[2]) || !/^[0-9a-f]{6}$/.test(p[4])) return null;
  const d = p[3];
  if (d[0] === '=' ? !letras(d.slice(1)) || letras(d.slice(1)) !== d.slice(1) : !tem(d)) return null;
  return { forma: p[1], estilo: p[2], desenho: d, cor2: '#' + p[4] };
}

/* ---------- desenho: uma lista de camadas que serve para o SVG e para a tela ---------- */
export interface Camada {
  d?: string;
  texto?: string;
  cor: string;
  /** espessura do traço; ausente = cheio */
  traco?: number;
  tracejado?: [number, number];
  /** escala em volta do centro (24,24) */
  k?: number;
  /** o desenho mora numa caixa de 24: escala e centro próprios */
  caixa?: boolean;
  y?: number;
  corta?: boolean;
}
const lum = (c: string): number => {
  const v = parseInt(c.slice(1), 16);
  return 0.3 * (v >> 16) + 0.59 * ((v >> 8) & 255) + 0.11 * (v & 255);
};
/** a cor do desenho tem de ler em cima do fundo: usa a 2ª cor; sem contraste, cai em claro ou escuro */
const sobre = (cor2: string, fundo: string): string => (Math.abs(lum(cor2) - lum(fundo)) > 62 ? cor2 : lum(fundo) > 140 ? '#1a1c20' : '#ffffff');
export function camadas(m: Marca, cor: string, arte: (desenho: string) => string): Camada[] {
  const f = FORMAS[m.forma];
  const c2 = sobre(m.cor2, cor);
  const l: Camada[] = [{ d: f, cor }];
  let ink = c2;
  let k = 0.9;
  let y = 0;
  const aro = (w: number, e: number, t?: [number, number]) => l.push({ d: f, cor: c2, traco: w, k: e, tracejado: t });
  switch (m.estilo) {
    case 'fino':
      aro(1.4, 0.88);
      break;
    case 'duplo':
      aro(2.2, 0.93);
      aro(0.9, 0.81);
      k = 0.82;
      break;
    case 'grosso':
      l[0].cor = c2;
      l.push({ d: f, cor, k: 0.82 });
      k = 0.84;
      break;
    case 'pontos':
      aro(1.8, 0.88, [1.8, 2.6]);
      k = 0.86;
      break;
    case 'faixa':
      l.push({ d: 'M0 15h48v18H0z', cor: c2, corta: true });
      ink = cor;
      k = 0.66;
      break;
    case 'meio':
      l.push({ d: 'M24 0h24v48H24z', cor: '#000000', traco: undefined, corta: true });
      l[l.length - 1].cor = escurece(cor);
      aro(1.4, 0.9);
      break;
    case 'chao':
      l.push({ d: 'M0 34q24-7 48 0v14H0z', cor: c2, corta: true });
      k = 0.74;
      y = -4.5;
      break;
    case 'raios':
      l.push({ d: Array.from({ length: 12 }, (_, i) => `M24 24L${pt(i / 12, 40)}L${pt((i + 0.5) / 12, 40)}z`).join(''), cor: escurece(cor), corta: true });
      aro(1.6, 0.92);
      break;
    case 'cruz':
      l.push({ d: 'M0 0h24v24H0zM24 24h24v24H24z', cor: escurece(cor), corta: true });
      aro(1.4, 0.9);
      break;
  }
  // forma estreita embaixo: o desenho sobe um pouco
  if (m.forma === 'escudo' || m.forma === 'brasao') y -= 1.6;
  if (m.forma === 'gota') (y += 4.2), (k *= 0.86);
  if (m.forma === 'losango') k *= 0.82;
  if (m.desenho[0] === '=') {
    const s = m.desenho.slice(1);
    l.push({ texto: s, cor: ink, k: k * [1, 1.12, 0.92, 0.7][Math.min(3, s.length)], y });
  } else l.push({ d: arte(m.desenho), cor: ink, caixa: true, k: k * 1.24, y });
  return l;
}
const pt = (f: number, r: number): string => `${(24 + Math.sin(f * Math.PI * 2) * r).toFixed(2)} ${(24 - Math.cos(f * Math.PI * 2) * r).toFixed(2)}`;
function escurece(c: string): string {
  const v = parseInt(c.slice(1), 16);
  const g = (n: number) => Math.round(n * 0.76).toString(16).padStart(2, '0');
  return '#' + g(v >> 16) + g((v >> 8) & 255) + g(v & 255);
}
const FONTE = "'Barlow SC',Fredoka,system-ui,sans-serif";
let serie = 0;
export function svgDe(m: Marca, cor: string, tam: number, arte: (d: string) => string): string {
  const id = `mk${++serie}`;
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const corpo = camadas(m, cor, arte)
    .map((c) => {
      const k = c.k ?? 1;
      const y = c.y ?? 0;
      if (c.texto) return `<text x="24" y="${24 + y}" dy=".35em" text-anchor="middle" font-family="${FONTE}" font-weight="800" font-size="${(26 * k).toFixed(1)}" fill="${c.cor}">${esc(c.texto)}</text>`;
      const q = c.caixa ? 12 : 24;
      const tr = k !== 1 || y || c.caixa ? ` transform="translate(24 ${24 + y}) scale(${k.toFixed(3)}) translate(${-q} ${-q})"` : '';
      return c.traco ? `<path d="${c.d}"${tr} fill="none" stroke="${c.cor}" stroke-width="${c.traco}"${c.tracejado ? ` stroke-dasharray="${c.tracejado.join(' ')}"` : ''}/>` : `<path d="${c.d}"${tr} fill="${c.cor}" fill-rule="${c.caixa ? 'evenodd' : 'nonzero'}"${c.corta ? ` clip-path="url(#${id})"` : ''}/>`;
    })
    .join('');
  return `<svg class="of-logo" viewBox="0 0 48 48" width="${tam}" height="${tam}" aria-hidden="true"><clipPath id="${id}"><path d="${FORMAS[m.forma]}"/></clipPath>${corpo}</svg>`;
}
/** mesma coisa na tela de pintura, com o centro na origem e raio 23,5 */
export function pintaMarca(x: CanvasRenderingContext2D, m: Marca, cor: string, arte: (d: string) => string): void {
  const fora = new Path2D(FORMAS[m.forma]);
  for (const c of camadas(m, cor, arte)) {
    x.save();
    if (c.corta) {
      x.translate(-24, -24);
      x.clip(fora);
      x.translate(24, 24);
    }
    x.translate(0, c.y ?? 0);
    x.scale(c.k ?? 1, c.k ?? 1);
    if (c.texto) {
      x.font = `800 26px ${FONTE}`;
      x.textAlign = 'center';
      x.textBaseline = 'alphabetic';
      x.fillStyle = c.cor;
      x.fillText(c.texto, 0, 9.1);
    } else {
      const q = c.caixa ? 12 : 24;
      x.translate(-q, -q);
      const p = new Path2D(c.d);
      if (c.traco) {
        x.lineWidth = c.traco;
        x.strokeStyle = c.cor;
        x.setLineDash(c.tracejado ?? []);
        x.stroke(p);
      } else {
        x.fillStyle = c.cor;
        x.fill(p, c.caixa ? 'evenodd' : 'nonzero');
      }
    }
    x.restore();
  }
}
/** vitrine: `n` logotipos prontos, sempre os mesmos para a mesma semente, sem repetir desenho com a mesma forma */
export function prontos(desenhos: readonly string[], cores2: readonly string[], n: number, semente = 1): string[] {
  let s = semente >>> 0 || 1;
  const r = (k: number) => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0), Math.floor((s / 4294967296) * k));
  const formas = Object.keys(FORMAS);
  const vistos = new Set<string>();
  const out: string[] = [];
  for (let i = 0; out.length < n && i < n * 20; i++) {
    const desenho = desenhos[(i * 7 + r(3)) % desenhos.length];
    const forma = formas[r(formas.length)];
    if (vistos.has(desenho + forma)) continue;
    vistos.add(desenho + forma);
    out.push(junta({ forma, estilo: ESTILOS[r(ESTILOS.length)], desenho, cor2: cores2[r(cores2.length)] }));
  }
  return out;
}
