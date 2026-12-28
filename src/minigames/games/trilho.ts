/* TRILHO — empurre os blocos para abrir caminho e tirar a chave dourada pela saída. */
import { INK, arrow, clamp, keyShape, rr, tile } from '../draw';
import type { Ctx, Gesture, Mech, MechDef, Pt } from '../types';

interface Blk {
  x: number;
  y: number;
  len: number;
  h: boolean; // horizontal?
  col: string;
  vx: number; // posição desenhada (em casas)
  vy: number;
}
const WOOD = ['#c98b4a', '#a86e36', '#d9a05a', '#b57a40'];
function make(): Mech {
  let N = 4;
  let cs = 110;
  let ox = 0;
  let oy = 0;
  let blocks: Blk[] = [];
  let exitRow = 1;
  let drag = -1;
  let grabOff = 0;
  let out = -1; // animação da chave saindo
  let cache: { key: string; mv: [number, number] | null } = { key: '', mv: null };
  const key = (st: number[]) => st.join(',');
  const state = () => blocks.map((b) => (b.h ? b.x : b.y));
  const occ = (st: number[], skip: number): boolean[] => {
    const o: boolean[] = Array(N * N).fill(false);
    blocks.forEach((b, i) => {
      if (i === skip) return;
      for (let k = 0; k < b.len; k++) o[b.h ? b.y * N + st[i] + k : (st[i] + k) * N + b.x] = true;
    });
    return o;
  };
  /** até onde o bloco i pode ir (min, max) no estado st */
  const range = (st: number[], i: number): [number, number] => {
    const b = blocks[i];
    const o = occ(st, i);
    const cell = (p: number) => (b.h ? o[b.y * N + p] : o[p * N + b.x]);
    let lo = st[i];
    let hi = st[i];
    while (lo > 0 && !cell(lo - 1)) lo--;
    while (hi + b.len < N && !cell(hi + b.len)) hi++;
    return [lo, hi];
  };
  /** busca em largura: lista de jogadas [bloco, novaPosição] até a chave (bloco 0) chegar na saída */
  const solve = (from: number[], cap = 6000): [number, number][] | null => {
    const prev = new Map<string, { p: string; mv: [number, number] } | null>([[key(from), null]]);
    const q: number[][] = [from];
    while (q.length && prev.size < cap) {
      const st = q.shift()!;
      if (st[0] + blocks[0].len === N) {
        const mvs: [number, number][] = [];
        let k = key(st);
        for (let e = prev.get(k); e; e = prev.get(k)) {
          mvs.unshift(e.mv);
          k = e.p;
        }
        return mvs;
      }
      for (let i = 0; i < blocks.length; i++) {
        const [lo, hi] = range(st, i);
        for (let p = lo; p <= hi; p++) {
          if (p === st[i]) continue;
          const ns = st.slice();
          ns[i] = p;
          const nk = key(ns);
          if (prev.has(nk)) continue;
          prev.set(nk, { p: key(st), mv: [i, p] });
          q.push(ns);
        }
      }
    }
    return null;
  };
  const next = (): [number, number] | null => {
    const k = key(state());
    if (cache.key !== k) cache = { key: k, mv: solve(state())?.[0] ?? null };
    return cache.mv;
  };
  const center = (b: Blk, p = b.h ? b.x : b.y): Pt => ({ x: ox + ((b.h ? p : b.x) + (b.h ? b.len / 2 : 0.5)) * cs, y: oy + ((b.h ? b.y : p) + (b.h ? 0.5 : b.len / 2)) * cs });
  const setPos = (i: number, p: number, c: Ctx) => {
    const b = blocks[i];
    if ((b.h ? b.x : b.y) === p) return;
    if (b.h) b.x = p;
    else b.y = p;
    c.sfx.drop();
    if (i === 0 && b.x + b.len === N) {
      out = 0;
      drag = -1;
      c.sfx.unlock2();
      c.win();
    }
  };
  return {
    init(c) {
      N = [4, 5, 6][c.diff - 1];
      cs = Math.min(112, 470 / N);
      ox = 480 - (N * cs) / 2;
      oy = 322 - (N * cs) / 2;
      const want = [2, 4, 6][c.diff - 1];
      let best: { b: Blk[]; n: number } | null = null;
      const t0 = performance.now();
      for (let tries = 0; tries < 400 && (tries < 12 || performance.now() - t0 < 70); tries++) {
        exitRow = 1 + c.ri(N - 2);
        blocks = [{ x: 0, y: exitRow, len: 2, h: true, col: '#ffcf2e', vx: 0, vy: exitRow }];
        const nb = [3, 6, 9][c.diff - 1] + c.ri(2);
        const o: boolean[] = Array(N * N).fill(false);
        o[exitRow * N] = o[exitRow * N + 1] = true;
        for (let k = 0, guard = 0; k < nb && guard < 80; guard++) {
          // o primeiro bloco sempre fica de pé na frente da chave (senão não tem graça)
          const h = k > 0 && c.rng() < 0.4;
          const len = c.rng() < (N > 4 ? 0.35 : 0.15) ? 3 : 2;
          const x = k === 0 ? 2 + c.ri(N - 2) : c.ri(h ? N - len + 1 : N);
          const y = k === 0 ? Math.max(0, Math.min(N - len, exitRow - c.ri(len))) : c.ri(h ? N : N - len + 1);
          if (h && y === exitRow) continue;
          const cellsI = [...Array(len)].map((_, q) => (h ? y * N + x + q : (y + q) * N + x));
          if (cellsI.some((q) => o[q])) continue;
          cellsI.forEach((q) => (o[q] = true));
          blocks.push({ x, y, len, h, col: WOOD[k % WOOD.length], vx: x, vy: y });
          k++;
        }
        const s = solve(state());
        if (!s) continue;
        const sc = (n: number) => (n >= want ? n - want : (want - n) * 3);
        if (!best || sc(s.length) < sc(best.n)) best = { b: blocks.map((q) => ({ ...q })), n: s.length };
        if (s.length >= want && s.length <= want + 2) break;
      }
      if (best) blocks = best.b;
      cache = { key: '', mv: null };
    },
    update(dt) {
      blocks.forEach((b, i) => {
        if (i === drag) return;
        b.vx += (b.x - b.vx) * Math.min(1, dt * 20);
        b.vy += (b.y - b.vy) * Math.min(1, dt * 20);
      });
      if (out >= 0) {
        out += dt;
        blocks[0].vx += dt * 7;
      }
    },
    draw(g, c) {
      // bandeja
      tile(g, ox - 22, oy - 22, N * cs + 44, N * cs + 44, '#5a3a8a', { r: 26 });
      g.fillStyle = '#2b1b52';
      rr(g, ox - 4, oy - 4, N * cs + 8, N * cs + 8, 12);
      g.fill();
      g.fillStyle = 'rgba(255,255,255,.05)';
      for (let i = 0; i < N * N; i++) if (((i % N) + Math.floor(i / N)) & 1) g.fillRect(ox + (i % N) * cs, oy + Math.floor(i / N) * cs, cs, cs);
      // saída
      const ey = oy + exitRow * cs;
      g.fillStyle = '#2b1b52';
      g.fillRect(ox + N * cs - 2, ey + 6, 30, cs - 12);
      const ax = ox + N * cs + 34 + Math.sin(c.t * 5) * 6;
      arrow(g, ax, ey + cs / 2, ax + 62, ey + cs / 2, 16, '#7dff9a');
      g.save();
      g.beginPath();
      g.rect(ox - 4, oy - 4, N * cs + 200, N * cs + 8);
      g.clip();
      blocks.forEach((b, i) => {
        const w = (b.h ? b.len : 1) * cs - 10;
        const h = (b.h ? 1 : b.len) * cs - 10;
        const x = ox + b.vx * cs + 5;
        const y = oy + b.vy * cs + 5;
        tile(g, x, y, w, h, b.col, { r: 16, press: i === drag ? 0.6 : 0, glow: i === 0 ? '#fff36b' : undefined });
        if (i === 0) keyShape(g, x + w / 2 - 4, y + h / 2 - 4, Math.min(1, cs / 120) * 0.9, [1, 0.4, 0.8], '#fff6c8');
        else {
          g.strokeStyle = 'rgba(42,11,92,.25)';
          g.lineWidth = 4;
          g.lineCap = 'round';
          for (let k = 1; k <= 2; k++) {
            g.beginPath();
            if (b.h) {
              g.moveTo(x + 18, y + (h * k) / 3 - 3);
              g.lineTo(x + w - 18, y + (h * k) / 3 - 3);
            } else {
              g.moveTo(x + (w * k) / 3, y + 16);
              g.lineTo(x + (w * k) / 3, y + h - 24);
            }
            g.stroke();
          }
        }
      });
      g.restore();
      void INK;
    },
    down(x, y, c) {
      if (out >= 0) return;
      const cx = Math.floor((x - ox) / cs);
      const cy = Math.floor((y - oy) / cs);
      drag = blocks.findIndex((b) => (b.h ? cy === b.y && cx >= b.x && cx < b.x + b.len : cx === b.x && cy >= b.y && cy < b.y + b.len));
      if (drag < 0) return;
      const b = blocks[drag];
      grabOff = b.h ? (x - ox) / cs - b.x : (y - oy) / cs - b.y;
      c.sfx.pick();
    },
    move(x, y, c) {
      if (drag < 0) return;
      const b = blocks[drag];
      const [lo, hi] = range(state(), drag);
      const p = clamp((b.h ? (x - ox) / cs : (y - oy) / cs) - grabOff, lo, hi);
      if (b.h) b.vx = p;
      else b.vy = p;
      const i = drag;
      if (i === 0 && Math.round(p) + b.len === N) setPos(i, Math.round(p), c);
    },
    up(_x, _y, c) {
      if (drag < 0) return;
      const i = drag;
      const b = blocks[i];
      drag = -1;
      setPos(i, Math.round(b.h ? b.vx : b.vy), c);
    },
    key(k, c) {
      // com o botão apertado em cima de um bloco, as setas empurram o bloco uma casa
      if (!c.pressed || drag < 0) return false;
      const b = blocks[drag];
      const d = b.h ? (k === 'right' ? 1 : k === 'left' ? -1 : 0) : k === 'down' ? 1 : k === 'up' ? -1 : 0;
      if (!d) return true;
      const cur = b.h ? b.x : b.y;
      const [lo, hi] = range(state(), drag);
      const p = clamp(cur + d, lo, hi);
      if (p === cur) return true;
      const i = drag;
      if (b.h) b.vx = p;
      else b.vy = p;
      setPos(i, p, c);
      if (drag >= 0) {
        const q = center(b);
        c.px = q.x;
        c.py = q.y;
      }
      return true;
    },
    hint(): Gesture | null {
      if (out >= 0) return null;
      const mv = next();
      if (!mv) return null;
      const b = blocks[mv[0]];
      return { t: 'drag', path: [center(b), center(b, mv[1])] };
    },
    keyHint(c) {
      if (out >= 0) return null;
      const mv = next();
      if (!mv) return 'wait';
      const b = blocks[mv[0]];
      const q = center(b);
      const on = Math.hypot(c.px - q.x, c.py - q.y) < 3;
      if (c.pressed) {
        if (drag !== mv[0]) return 'release';
        const cur = b.h ? b.x : b.y;
        return mv[1] > cur ? (b.h ? 'right' : 'down') : b.h ? 'left' : 'up';
      }
      return on ? 'press' : 'tab';
    },
    snaps: () => (out >= 0 ? [] : blocks.map((b) => center(b))),
  };
}
export const trilho: MechDef = { id: 'trilho', kind: 'arrastar', name: 'Trilho', say: () => '', make };
