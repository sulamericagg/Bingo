/* ============================================================
 *  BUILD DO OURO TRUCK COMO APLICATIVO (APP=ouro) e a trava do outro lado.
 *   trocas()      põe os arquivos de src/ouro-app/troca no lugar do que é do Bloop World
 *   sons()        tira os sons e as músicas dos outros jogos
 *   textos()      leva para cada idioma só os textos que o aplicativo usa
 *   confere()     o build FALHA se entrar lobby, carteira, grupo, passe, outro jogo ou a palavra "Bloop"
 *   soNoOuro()    no build do Bloop World: nada de src/ouro-app (mapa do Brasil, elenco, textos) entra no pacote dele
 * ============================================================ */
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { dirname, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Plugin, UserConfig } from 'vite';

const RAIZ = fileURLToPath(new URL('../../', import.meta.url));
const SRC = resolve(RAIZ, 'src');
const APP = resolve(SRC, 'ouro-app');
/** caminho dentro do projeto, com barra normal */
const rel = (id: string): string => relative(RAIZ, id.split('?')[0].replace(/^\0/, '')).split(sep).join('/');
export const VERSAO = JSON.parse(readFileSync(resolve(APP, 'versao.json'), 'utf8')) as { nome: string; pacote: string; versao: string; codigo: number; servidor?: string; video?: string };
/** endereço do servidor do comboio e dos ajustes; vazio = aplicativo sem internet */
/** bloco de vídeo com prêmio do AdMob; vazio = sem anúncio. O de exemplo do Google não passa */
const VIDEO = VERSAO.video ?? '';
if (VIDEO && (!/^ca-app-pub-\d{16}\/\d{10}$/.test(VIDEO) || VIDEO.includes('3940256099942544'))) throw new Error('versao.json: `video` não é um bloco real do AdMob');
const API = process.env.OURO_API ?? VERSAO.servidor ?? '';

/** arquivo do Bloop World → quem entra no lugar (em src/ouro-app/troca) */
const TROCAS: Record<string, string> = {
  'ui/startmenu/index.ts': 'menu.ts',
  'core/storage.ts': 'storage.ts',
  'audio/music/index.ts': 'musica.ts',
  'games/ouro/conteudo.ts': 'conteudo.ts',
  '3d/model/marca.ts': 'marca.ts',
  ...Object.fromEntries(
    ['core/economy.ts', 'hub/registry.ts', 'party/contract.ts', 'party/face.ts', 'party/hud.ts', 'party/join.ts', 'services/ads.ts', 'services/adbreaks.ts', 'services/leaderboard.ts', 'social/net.ts'].map((f) => [f, 'sem-hub.ts']),
  ),
};
/** pastas que nunca entram no aplicativo */
const FORA = /^src\/(hub|party(?!\/(backoff|relay)\.ts)|pass|pet|social|account|home|home3d|mirror|studio|cinema|creatures|caca|game|minigames|music|services|intro3d)\/|^src\/games\/(?!ouro\/|garimpo\/|voo\/voice\.ts)/;
/** nomes internos que não aparecem para ninguém: ponte nativa do modelo do aparelho e variável de teste */
const INTERNO = /BloopDevice|__bloopGfx/g;

function trocas(): Plugin {
  return {
    name: 'ouro-trocas',
    enforce: 'pre',
    resolveId(fonte, quem) {
      if (!quem || !fonte.startsWith('.')) return null;
      const alvo = resolve(dirname(quem.split('?')[0]), fonte);
      for (const fim of ['', '.ts', '/index.ts']) {
        const t = TROCAS[relative(SRC, alvo + fim).split(sep).join('/')];
        if (t) return resolve(APP, 'troca', t);
      }
      return null;
    },
  };
}

/** sons e músicas que vão; o resto é dos outros jogos ('hub' é o tema de reserva das vinhetas) */
const SONS = new Set(['base', 'garimpo', 'ouro', 'hub']);
type No = { type: string; start: number; end: number; [k: string]: any };
const idDe = (n?: No): string | undefined => n?.properties?.find((q: No) => q.key?.name === 'id')?.value?.value;
/** letreiro "BLOOP" das máquinas e dos pneus vira "ROSS" (é desenho de textura, não texto traduzido); nomes internos "bloop-" viram "ouro-" */
export function letreiros(): Plugin {
  return {
    name: 'ouro-letreiros',
    enforce: 'pre',
    transform(code, id) {
      if (!id.startsWith(SRC) || !/\.ts$/.test(id)) return null;
      let novo = code.replace(/'BLOOP\b/g, "'ROSS").replace('Trocar moedas Bloop', 'Trocar moedas').replace(/(['"`])bloop(?=['"`-])/g, '$1ouro');
      if (id.endsWith('/3d/model/decals.ts')) {
        // engrenagem da marca: no miolo vai um R recortado, e não o rosto do personagem do outro aplicativo
        const rosto = /for \(const s of \[-1, 1\]\) \{\s*x\.beginPath\(\);\s*x\.ellipse\([\s\S]*?x\.stroke\(\);/;
        if (!rosto.test(novo)) this.error('decals.ts mudou: confira o rosto no miolo da engrenagem (letreiros, em scripts/ouro-app/vite.ts)');
        novo = novo.replace(rosto, "x.textAlign = 'center'; x.font = font(r * 0.66); x.fillText('R', cx, cy + r * 0.05); x.textAlign = 'left';");
      }
      return novo === code ? null : { code: novo, map: null };
    },
  };
}
/** tira dos arquivos de som cada `definePack({ id })` e cada tema de `T` que não está em SONS */
function sons(): Plugin {
  return {
    name: 'ouro-sons',
    transform(code, id) {
      if (!/\/src\/audio\/(packs\/(arcade|worlds)|music\/themes)\.ts$/.test(id)) return null;
      const tira: [number, number][] = [];
      for (const n of (this.parse(code) as unknown as { body: No[] }).body) {
        if (n.type === 'ExpressionStatement' && n.expression.callee?.name === 'definePack') {
          if (!SONS.has(idDe(n.expression.arguments[0]) ?? '')) tira.push([n.start, n.end]);
        } else if (n.type === 'VariableDeclaration' && n.declarations[0].id.name === 'T') {
          const { elements, end } = n.declarations[0].init as No;
          elements.forEach((e: No, i: number) => !SONS.has(idDe(e) ?? '') && tira.push([e.start, elements[i + 1]?.start ?? end - 1]));
        }
      }
      let novo = code;
      for (const [a, b] of tira.reverse()) novo = novo.slice(0, a) + novo.slice(b);
      return { code: novo, map: null };
    },
  };
}

const LOCAL = /\/src\/i18n\/locales\/(\w+)\.ts$/;
function textos(): Plugin {
  const dic: Record<string, Record<string, string>> = {};
  let build = false;
  return {
    name: 'ouro-textos',
    enforce: 'pre',
    configResolved: (c) => void (build = c.command === 'build'),
    transform(code, id) {
      const l = LOCAL.exec(id)?.[1];
      if (!l || !build) return null;
      // o arquivo é JSON com um "export default" na frente
      dic[l] = JSON.parse(code.slice(code.indexOf('{'), code.lastIndexOf('}') + 1).replace(/,\s*}$/, '}'));
      return { code: `export default JSON.parse("@@TEXTOS_${l}@@");`, map: null };
    },
    generateBundle(_, bundle) {
      const js = Object.values(bundle).filter((c) => c.type === 'chunk');
      const tudo = js.map((c) => c.code).join('\n');
      const usa = new Set([...tudo.matchAll(/["'`]([a-z][\w]*(?:\.[\w-]+)+)["'`]/gi)].map((m) => m[1]));
      const comeco = [...new Set([...tudo.matchAll(/`([a-z]\w*(?:\.[\w-]+)*\.)\$\{/gi)].map((m) => m[1]))];
      const com = new Set<string>();
      let n = 0;
      for (const c of js)
        c.code = c.code.replace(/JSON\.parse\((["'`])@@TEXTOS_(\w+)@@\1\)/, (_m, _q, l: string) => {
          const d: Record<string, string> = {};
          for (const [k, v] of Object.entries(dic[l])) {
            if (!usa.has(k) && !comeco.some((p) => k.startsWith(p))) continue;
            if (/bloop/i.test(v)) com.add(k);
            else d[k] = v;
          }
          n++;
          return `JSON.parse(${JSON.stringify(JSON.stringify(d))})`;
        });
      if (n !== Object.keys(dic).length) this.error(`textos: ${n} de ${Object.keys(dic).length} idiomas gravados`);
      if (com.size) this.warn(`textos que citam Bloop ficaram de fora: ${[...com].join(', ')}`);
    },
  };
}

function confere(): Plugin {
  return {
    name: 'ouro-confere',
    enforce: 'post',
    generateBundle(_, bundle) {
      // a licença da letra pede que o texto dela vá junto
      this.emitFile({ type: 'asset', fileName: 'licencas/Barlow-OFL.txt', source: readFileSync(resolve(APP, 'fontes/OFL.txt'), 'utf8') });
      const erros: string[] = [];
      const guarda = new Set([...readFileSync(resolve(APP, 'troca/storage.ts'), 'utf8').matchAll(/'(\w+)'(?= \||>)/g)].map((m) => m[1]));
      const pesos: [string, number][] = [];
      for (const [nome, c] of Object.entries(bundle)) {
        const texto = c.type === 'chunk' ? c.code : /\.(css|html|json|svg|js|txt)$/.test(nome) ? (typeof c.source === 'string' ? c.source : Buffer.from(c.source).toString()) : '';
        const m = texto.replace(INTERNO, '').split(API || '\0').join('').match(/.{0,50}bloop.{0,50}/gi);
        if (m) erros.push(`"Bloop" em ${nome}: ${m.slice(0, 6).join('  |  ')}`);
        if (c.type !== 'chunk') continue;
        for (const [id, x] of Object.entries(c.modules)) {
          if (!x.renderedLength) continue;
          const f = rel(id);
          pesos.push([f.replace(/^.*node_modules\//, 'npm: '), x.renderedLength]);
          if (FORA.test(f)) erros.push(`entrou ${f}, chamado por ${(this.getModuleInfo(id)?.importers ?? []).map(rel).slice(0, 3).join(', ')}`);
          if (!f.startsWith('src/') || !f.endsWith('.ts') || !existsSync(resolve(RAIZ, f))) continue;
          const fonte = readFileSync(resolve(RAIZ, f), 'utf8');
          if (/import \{[^}]*\bsave\b[^}]*\} from '[./]*(core\/)?storage'/.test(fonte)) for (const [, k] of fonte.matchAll(/\bsave\.(\w+)/g)) if (!guarda.has(k)) erros.push(`${f} lê save.${k}, que não existe em src/ouro-app/troca/storage.ts`);
        }
      }
      if (process.env.PESOS) for (const [f, n] of pesos.sort((a, b) => b[1] - a[1]).slice(0, 30)) console.log(String(Math.round(n / 1024)).padStart(6), 'KB ', f);
      if (erros.length) this.error(`O pacote do Ouro Truck levou o que não devia:\n  ${[...new Set(erros)].join('\n  ')}`);
    },
  };
}

/** versão da loja: `?debug` e os atalhos de roteiro não existem no código */
function semDebug(): Plugin {
  return {
    name: 'ouro-sem-debug',
    enforce: 'pre',
    transform: (code, id) => (process.env.BLOOP_TESTE !== '1' && /\/src\/.*\.ts$/.test(id) && code.includes("location.search.includes('") ? { code: code.replace(/location\.search\.includes\('(debug|carreira)'\)/g, 'false'), map: null } : null),
  };
}

/** para o vite.config.ts do Bloop World: o que é só do Ouro Truck fica fora, e o pacote dele não muda */
export function soNoOuro(): Plugin {
  return {
    name: 'bloop-sem-ouro-app',
    enforce: 'pre',
    transform: (code, id) => (LOCAL.test(id) && code.includes('"otapp.') ? { code: code.replace(/^\s*"otapp\.[^\n]*\n/gm, ''), map: null } : null),
    generateBundle(_, bundle) {
      for (const c of Object.values(bundle))
        if (c.type === 'chunk')
          for (const id of Object.keys(c.modules)) if (rel(id).startsWith('src/ouro-app/')) this.error(`${rel(id)} é só do Ouro Truck e entrou no Bloop World`);
    },
  };
}

export const ouro = (): UserConfig => ({
  root: APP,
  base: './',
  worker: { format: 'es', plugins: () => [trocas(), letreiros()] },
  publicDir: false,
  cacheDir: resolve(RAIZ, 'node_modules/.vite-ouro'),
  define: { __OURO_VIDEO__: JSON.stringify(VIDEO), __OURO_API__: JSON.stringify(API), __OURO_CODIGO__: String(Number(process.env.VERSION_CODE) || VERSAO.codigo), __APP_VERSION__: JSON.stringify(process.env.VERSION_NAME || VERSAO.versao), __TESTE__: JSON.stringify(process.env.BLOOP_TESTE === '1') },
  plugins: [trocas(), semDebug(), letreiros(), sons(), textos(), confere()],
  server: { fs: { allow: [RAIZ, realpathSync(resolve(RAIZ, 'node_modules'))] } },
  build: { target: 'es2020', outDir: resolve(RAIZ, 'dist-ouro'), emptyOutDir: true, assetsInlineLimit: 0, chunkSizeWarningLimit: 4000 },
});
