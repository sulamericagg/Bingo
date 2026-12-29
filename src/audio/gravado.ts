/* ============================================================
 *  BLOOP AUDIO — sons GRAVADOS (bancos de amostras CC0; autores em docs/AUDIO.md).
 *
 *  Cada banco é um mp3 mono com as amostras em fila (src/audio/gravados/<banco>.mp3) e um índice de onde cada
 *  uma começa. É baixado só quando um som dele é pedido. No pacote de um jogo:
 *      quebra: S(receita, 0.4, { rec: 'blocos.pedra' })
 *  toca a gravação; sem o arquivo (sem rede, formato recusado), toca a receita sintetizada de sempre.
 *  Montagem dos bancos: scripts/som/monta.py.
 * ============================================================ */
import INDICE from './gravados/indice.json';

interface Grupo {
  /** [começo, duração] de cada amostra (s) */
  t: number[][];
  /** laço: segundos do fim que se fundem com o começo */
  cruza?: number;
}
type Banco = { marca: number; sons: Record<string, Grupo> };
const IDX = INDICE as unknown as Record<string, Banco>;
const URLS = import.meta.glob('./gravados/*.mp3', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

const SR = 32000;
const prontos = new Map<string, Float32Array>();
const vindo = new Map<string, Promise<Float32Array | null>>();
const falhou = new Map<string, number>();

/** baixa e decodifica um banco (uma vez). null = não deu: quem pediu usa a síntese */
export function carregarBanco(id: string): Promise<Float32Array | null> {
  const tem = prontos.get(id);
  if (tem) return Promise.resolve(tem);
  const v = vindo.get(id);
  if (v) return v;
  const url = URLS[`./gravados/${id}.mp3`];
  const idx = IDX[id];
  const W = window as unknown as { OfflineAudioContext?: typeof OfflineAudioContext; webkitOfflineAudioContext?: typeof OfflineAudioContext };
  const OAC = W.OfflineAudioContext || W.webkitOfflineAudioContext;
  // falhou há pouco: só tenta de novo depois de meio minuto
  if (!url || !idx || !OAC || performance.now() - (falhou.get(id) ?? -1e9) < 30000) return Promise.resolve(null);
  const p = (async () => {
    try {
      const r = await fetch(url);
      if (!r.ok) throw new Error(String(r.status));
      const raw = await r.arrayBuffer();
      const oc = new OAC(1, 1, SR);
      const buf = await new Promise<AudioBuffer>((ok, no) => {
        const q = oc.decodeAudioData(raw, ok, no) as Promise<AudioBuffer> | undefined;
        q?.then?.(ok, no);
      });
      const d = buf.getChannelData(0);
      // alguns decodificadores deixam ~50 ms de silêncio a mais no começo do mp3: alinha pelo 1º som
      let i = 0;
      while (i < d.length && Math.abs(d[i]) < 0.00316) i++;
      const erro = Math.round(i - idx.marca * SR);
      const alinhado = Math.abs(erro) > SR * 0.002 && Math.abs(erro) < SR * 0.12 ? (erro > 0 ? d.slice(erro) : com(-erro, d)) : d;
      prontos.set(id, alinhado);
      return alinhado;
    } catch (e) {
      console.warn('[audio] banco', id, e);
      falhou.set(id, performance.now());
      return null;
    } finally {
      vindo.delete(id);
    }
  })();
  vindo.set(id, p);
  return p;
}
function com(n: number, d: Float32Array): Float32Array {
  const o = new Float32Array(d.length + n);
  o.set(d, n);
  return o;
}

export const temGravado = (rec: string): boolean => {
  const [b, g] = rec.split('.');
  return !!IDX[b]?.sons[g] && !!URLS[`./gravados/${b}.mp3`];
};
export const bancoPronto = (rec: string): boolean => prontos.has(rec.split('.')[0]);

/** as amostras de 'banco.som' (cópias novas, prontas para tocar); null se o banco não veio */
export async function amostras(rec: string): Promise<AudioBuffer[] | null> {
  const [b, g] = rec.split('.');
  const d = await carregarBanco(b);
  const s = IDX[b]?.sons[g];
  if (!d || !s) return null;
  return s.t.map(([ini, dur]) => {
    const a = Math.round(ini * SR);
    const n = Math.round(dur * SR);
    const x = Math.round((s.cruza ?? 0) * SR);
    const L = n - x;
    const out = new AudioBuffer({ numberOfChannels: 1, length: Math.max(1, L), sampleRate: SR });
    const o = out.getChannelData(0);
    o.set(d.subarray(a, a + L));
    // laço sem emenda: a sobra do fim entra por baixo do começo
    for (let i = 0; i < x; i++) {
      const k = (i / x) * Math.PI * 0.5;
      o[i] = o[i] * Math.sin(k) + (d[a + L + i] ?? 0) * Math.cos(k);
    }
    return out;
  });
}
