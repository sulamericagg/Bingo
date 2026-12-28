#!/usr/bin/env node
/**
 * Taxa de acerto do reconhecimento tolerante (pt-BR de criança) — sem microfone, só texto transcrito.
 *   node scripts/test-cava-fala.mjs            mede o reconhecedor atual (falha se cair abaixo do piso)
 *   node scripts/test-cava-fala.mjs --antigo   mede o código de antes (parser.ts + gerador antigos do git)
 *   ... --erros                                lista o que errou
 */
import { build } from 'esbuild';
import { execSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { A, B } from './cava-fala-casos.mjs';

const ANTES = '7811fa4'; // último commit antes do reconhecedor novo
const antigo = process.argv.includes('--antigo');
const erros = process.argv.includes('--erros');
const dir = mkdtempSync(join(process.cwd(), 'node_modules', '.cavafala-'));
const stub = { name: 'stub', setup(b) { b.onResolve({ filter: /(3d\/common\/sfx|i18n)$/ }, (a) => ({ path: a.path, namespace: 'stub' })); b.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({ contents: 'export const t=(k,d,v)=>v?d.replace(/\\{(\\w+)\\}/g,(_,x)=>v[x]):d;export const sfx=new Proxy({}, {get:()=>()=>{}});export const fmt=String;export const getLang=()=>"pt";', loader: 'js' })); } };
const fold = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
try {
  let base = process.cwd();
  if (antigo) {
    base = join(dir, 'src-antigo');
    for (const f of execSync(`git ls-tree -r --name-only ${ANTES} shared src/games/cavafala`).toString().trim().split('\n').filter((x) => x.endsWith('.ts'))) {
      mkdirSync(dirname(join(base, f)), { recursive: true });
      writeFileSync(join(base, f), execSync(`git show ${ANTES}:${f}`, { maxBuffer: 1e8 }));
    }
  }
  const load = async (f, n) => {
    await build({ entryPoints: [join(base, f)], bundle: true, format: 'esm', platform: 'node', outfile: join(dir, n), logLevel: 'error', plugins: [stub] });
    return import(pathToFileURL(join(dir, n)).href);
  };
  const G = await load('shared/cavagen/index.ts', 'gen.mjs');
  const novo = !antigo && existsSync(join(base, 'shared/cavagen/fala.ts'));
  const has = (words, exp) => words.some((w) => fold(w) === exp);
  const words = (id) => G.CONCEPTS.find((c) => c.id === id)?.words ?? [];
  let modos;
  if (novo) {
    const F = await load('shared/cavagen/fala.ts', 'fala.mjs');
    modos = {
      'jogo (1ª opção)': (s, e) => { const r = F.entende([s]); return { ok: !!r.melhor && has(words(r.melhor.id), e), top3: r.opcoes.some((o) => has(words(o.id), e)), sure: r.certo, got: r.melhor?.id }; },
    };
  } else {
    const P = await load('src/games/cavafala/parser.ts', 'parser.mjs');
    const gad = (g, e) => !!g && has([...g.words, g.name()], e);
    // cópia fiel das duas entradas de voz do world.ts de antes
    modos = {
      'microfone ligado (padrão de antes)': (s, e) => { const p = P.parseBest([s]); const go = !!p.g && (p.sure || p.score >= 0.78); return { ok: go && gad(p.g, e), top3: [p.g, ...p.suggest].some((g) => gad(g, e)), sure: go, got: go ? p.g.id : null }; },
      'segurar para falar': (s, e) => { const p = P.parseBest([s]); if (p.g && p.sure && !p.rest.length && G.isCommand(s)) return { ok: gad(p.g, e), sure: true, got: p.g.id }; const r = G.generate(s); return { ok: r.confidence > 0.15 && has(words(r.plan.main.id), e), sure: true, got: r.plan.main.id }; },
    };
  }
  let piso = true;
  for (const [nome, f] of Object.entries(modos)) {
    console.log('\n' + (antigo ? '[ANTES] ' : '[AGORA] ') + nome);
    for (const [g, list] of [['A (ajuste)', A], ['B (conferência)', B], ['total', [...A, ...B]]]) {
      let ok = 0, top = 0, wrongSure = 0, perdeu = 0, primeira = 0;
      const miss = [];
      for (const c of list) {
        const r = f(c.falado, fold(c.esperado));
        // "direto" = criou sozinho e certo; "perguntou" = mostrou as figuras e a certa estava lá
        if (r.ok) primeira++;
        if (r.ok && r.sure) ok++;
        else miss.push(`${c.falado}→${r.got ?? '-'} (era ${c.esperado}${r.top3 ? ', está nas opções' : ''})`);
        if (r.ok || (r.top3 && !r.sure)) top++;
        else if (r.sure) wrongSure++;
        else perdeu++;
      }
      const pc = (n) => ((100 * n) / list.length).toFixed(1) + '%';
      console.log(`  ${g.padEnd(16)} ${ok}/${list.length} = ${pc(ok)} certo direto · ${pc(top)} contando o "você quis dizer?" · ${pc(wrongSure)} entregou coisa errada sem perguntar · ${pc(perdeu)} perguntou sem ter a certa · (1ª opção certa, perguntando ou não: ${pc(primeira)})`);
      if (erros && g !== 'total') console.log('    ' + miss.join('\n    '));
      if (novo && g === 'total' && (primeira / list.length < 0.85 || ok / list.length < 0.8)) piso = false;
    }
  }
  if (!piso) { console.error('abaixo do piso (85% na 1ª opção, 80% criando direto)'); process.exitCode = 1; }
} finally {
  rmSync(dir, { recursive: true, force: true });
}
