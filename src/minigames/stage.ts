/* ============================================================
 *  MINIJOGOS — palco: moldura, laço, entrada unificada
 *  (toque/mouse, teclado, controle), cursor, dica (mãozinha),
 *  festa da vitória e ganchos de teste.
 *  Coordenadas lógicas 1000×600, escaladas para caber no anfitrião.
 * ============================================================ */
import { INK, TAU, THEMES, backdrop, clamp, dist, hand, lerp } from './draw';
import { sfx } from './sfx';
import type { Ctx, Diff, Gesture, MechDef, MinigameOpts, MinigameResult, Pt, Theme } from './types';

export const W = 1000;
export const H = 600;

const CSS = `
.mg-root{position:absolute;inset:0;z-index:60;display:flex;align-items:center;justify-content:center;background:rgba(10,4,30,.74);touch-action:none;user-select:none;-webkit-user-select:none;animation:mgIn .2s ease-out;font-family:var(--font,Fredoka,system-ui,sans-serif)}
.mg-root.full{position:fixed;z-index:99990}
.mg-root.out{opacity:0;transition:opacity .22s}
.mg-panel{position:relative;border-radius:26px;padding:9px;box-shadow:0 7px 0 #120630,0 14px 40px rgba(0,0,0,.6);border:3px solid ${INK};animation:mgPop .26s cubic-bezier(.2,1.4,.5,1)}
.mg-panel canvas{display:block;border-radius:17px;box-shadow:0 0 0 3px ${INK};touch-action:none;outline:none}
.mg-btn{position:absolute;top:-12px;width:56px;height:56px;border-radius:50%;border:3px solid ${INK};display:grid;place-items:center;padding:0;cursor:pointer;box-shadow:0 4px 0 #120630;-webkit-tap-highlight-color:transparent}
.mg-btn:active{transform:translateY(3px);box-shadow:0 1px 0 #120630}
.mg-x{left:-12px;background:linear-gradient(#ff8a9a,#ff4a5e)}
.mg-h{right:-12px;background:linear-gradient(#fff3a0,#ffcf2e)}
.mg-h.pulse{animation:mgPulse 1s infinite}
@keyframes mgIn{from{opacity:0}}
@keyframes mgPop{from{transform:scale(.86)}}
@keyframes mgPulse{50%{transform:scale(1.1)}}
`;
let cssDone = false;
const X_SVG = `<svg viewBox="0 0 24 24" width="28" height="28"><path d="M6 6l12 12M18 6L6 18" stroke="#fff" stroke-width="4.5" stroke-linecap="round"/></svg>`;
const H_SVG = `<svg viewBox="0 0 24 24" width="30" height="30"><path d="M12 3a6.5 6.5 0 0 0-3.6 11.9V17h7.2v-2.1A6.5 6.5 0 0 0 12 3z" fill="#fff" stroke="${INK}" stroke-width="2"/><path d="M9.5 20h5" stroke="${INK}" stroke-width="2.4" stroke-linecap="round"/></svg>`;

/** gerador determinístico (mulberry32) */
function mulberry(a: number): () => number {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}
const THEME_OF: Theme[] = ['wood', 'metal', 'stone', 'magic'];

/** ponto do gesto no instante k (0..1) e se está apertando */
function gestureAt(g: Gesture, k: number, from: Pt): { x: number; y: number; press: number } {
  if (g.t === 'wait') return { x: from.x, y: from.y, press: 0 };
  if (g.t === 'tap' || g.t === 'hold') {
    const a = Math.min(1, k / 0.45);
    const e = 1 - (1 - a) ** 3;
    return { x: lerp(from.x, g.x, e), y: lerp(from.y, g.y, e), press: k > 0.5 && k < 0.92 ? 1 : 0 };
  }
  const p = g.path;
  if (k < 0.2) {
    const e = 1 - (1 - k / 0.2) ** 3;
    return { x: lerp(from.x, p[0].x, e), y: lerp(from.y, p[0].y, e), press: 0 };
  }
  const q = clamp((k - 0.26) / 0.62, 0, 1);
  let L = 0;
  const seg: number[] = [];
  for (let i = 1; i < p.length; i++) seg.push((L += dist(p[i - 1].x, p[i - 1].y, p[i].x, p[i].y)));
  const d = q * L;
  let i = 0;
  while (i < seg.length - 1 && seg[i] < d) i++;
  const d0 = i ? seg[i - 1] : 0;
  const f = seg.length ? clamp((d - d0) / Math.max(1e-6, seg[i] - d0), 0, 1) : 0;
  const a = p[i];
  const b = p[Math.min(p.length - 1, i + 1)];
  return { x: lerp(a.x, b.x, f), y: lerp(a.y, b.y, f), press: k >= 0.2 && k < 0.94 ? 1 : 0 };
}

export interface TestHook {
  id: string;
  done: boolean;
  ok: boolean;
  /** próximo gesto em pixels da tela (para o Playwright usar mouse/toque de verdade) */
  hint(): Gesture | null;
  /** próxima tecla que avança: Tab, Arrow*, 'down'/'up' (segurar/soltar Espaço), 'tap' (Enter), 'wait' */
  key(): { k: string; n?: number; ms?: number } | null;
  /** resolve sozinho com o ponteiro virtual (página de teste) */
  auto(on: boolean): void;
  close(): void;
}

export function runStage(def: MechDef, o: MinigameOpts): Promise<MinigameResult> {
  return new Promise((resolve) => {
    const host = o.host ?? document.body;
    if (!cssDone) {
      cssDone = true;
      const st = document.createElement('style');
      st.id = 'mg-css';
      st.textContent = CSS;
      document.head.appendChild(st);
    }
    const seed = (o.seed ?? Math.floor(Math.random() * 1e9)) >>> 0;
    const diff = clamp(Math.round(o.difficulty ?? 1), 1, 3) as Diff;
    const theme: Theme = o.theme ?? THEME_OF[hash(def.id) % 4];
    const T = THEMES[theme];
    const root = document.createElement('div');
    root.className = 'mg-root' + (host === document.body ? ' full' : '');
    root.dataset.touchIgnore = '';
    root.innerHTML = `<div class="mg-panel" style="background:linear-gradient(${T.frame},${T.frame2})"><canvas tabindex="0"></canvas>${o.canClose === false ? '' : `<button class="mg-btn mg-x" type="button" aria-label="×">${X_SVG}</button>`}<button class="mg-btn mg-h" type="button" aria-label="?">${H_SVG}</button></div>`;
    host.appendChild(root);
    const cv = root.querySelector('canvas')!;
    const g = cv.getContext('2d')!;
    const hintBtn = root.querySelector('.mg-h') as HTMLButtonElement;
    const fit = () => {
      const r = host === document.body ? { width: innerWidth, height: innerHeight } : host.getBoundingClientRect();
      const w = Math.max(200, Math.min(r.width - 44, (r.height - 40) * (W / H), 1100));
      cv.style.width = Math.round(w) + 'px';
      cv.style.height = Math.round((w * H) / W) + 'px';
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const pw = Math.round(Math.min(1600, w * dpr));
      if (cv.width !== pw) {
        cv.width = pw;
        cv.height = Math.round((pw * H) / W);
      }
    };
    fit();
    window.addEventListener('resize', fit);

    const rng = mulberry(seed ^ hash(def.id));
    const parts: { x: number; y: number; vx: number; vy: number; l: number; m: number; c: string; s: number; r: number }[] = [];
    let winT = -1;
    let shake = 0;
    let prog = -1;
    let hints = 0;
    let idle = 0;
    let ended = false;
    const t0 = performance.now();
    const ctx: Ctx = {
      W,
      H,
      diff,
      t: 0,
      px: W / 2,
      py: H * 0.6,
      pressed: false,
      rng,
      ri: (n) => Math.floor(rng() * n),
      pick: (a) => a[Math.floor(rng() * a.length)],
      shuffle: (a) => {
        for (let i = a.length - 1; i > 0; i--) {
          const j = Math.floor(rng() * (i + 1));
          [a[i], a[j]] = [a[j], a[i]];
        }
        return a;
      },
      sfx,
      win: () => {
        if (winT >= 0) return;
        winT = 0;
        sfx.win();
        ghost = null;
        for (let i = 0; i < 90; i++) {
          const a = Math.random() * TAU;
          const v = 240 + Math.random() * 520;
          parts.push({ x: W / 2, y: H * 0.45, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 260, l: 1.5, m: 1.5, c: ['#ff4f6a', '#ffcf2e', '#3ec05a', '#3a8aff', '#fff', '#ff7ad0'][i % 6], s: 7 + Math.random() * 8, r: Math.random() * TAU });
        }
      },
      good: (x, y) => {
        sfx.good();
        idle = 0;
        if (x !== undefined && y !== undefined) ctx.spark(x, y, '#fff36b', 12);
      },
      bad: (x, y) => {
        sfx.bad();
        shake = 0.28;
        if (x !== undefined && y !== undefined) ctx.spark(x, y, '#ff8a9a', 6);
      },
      spark: (x, y, col = '#fff36b', n = 10) => {
        for (let i = 0; i < n; i++) {
          const a = Math.random() * TAU;
          const v = 80 + Math.random() * 220;
          parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, l: 0.55, m: 0.55, c: col, s: 4 + Math.random() * 5, r: 0 });
        }
      },
      progress: (k) => (prog = k),
    };
    const mech = def.make();
    mech.init(ctx);

    /* ------------------------------ ponteiro (toque/mouse) ------------------------------ */
    let kb = false; // cursor do teclado/controle visível
    let pid = -1;
    const toLogic = (e: { clientX: number; clientY: number }): Pt => {
      const r = cv.getBoundingClientRect();
      return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H };
    };
    const toClient = (p: Pt): Pt => {
      const r = cv.getBoundingClientRect();
      return { x: r.left + (p.x / W) * r.width, y: r.top + (p.y / H) * r.height };
    };
    const down = (x: number, y: number) => {
      if (winT >= 0 || ctx.pressed) return;
      [ctx.px, ctx.py, ctx.pressed] = [x, y, true];
      idle = 0;
      ghost = null;
      sfx.unlock();
      mech.down?.(x, y, ctx);
    };
    const move = (x: number, y: number) => {
      [ctx.px, ctx.py] = [clamp(x, 0, W), clamp(y, 0, H)];
      if (winT < 0) mech.move?.(ctx.px, ctx.py, ctx);
    };
    const up = () => {
      if (!ctx.pressed) return;
      ctx.pressed = false;
      if (winT < 0) mech.up?.(ctx.px, ctx.py, ctx);
    };
    cv.addEventListener('pointerdown', (e) => {
      if (pid >= 0 || auto) return;
      e.preventDefault();
      e.stopPropagation();
      pid = e.pointerId;
      kb = false;
      try {
        cv.setPointerCapture(pid);
      } catch {
        /* */
      }
      const p = toLogic(e);
      down(p.x, p.y);
    });
    cv.addEventListener('pointermove', (e) => {
      if (auto || (pid >= 0 && e.pointerId !== pid)) return;
      if (pid < 0 && e.pointerType !== 'mouse') return;
      const p = toLogic(e);
      if (pid < 0) kb = false;
      move(p.x, p.y);
    });
    const pup = (e: PointerEvent) => {
      if (e.pointerId !== pid) return;
      pid = -1;
      up();
    };
    cv.addEventListener('pointerup', pup);
    cv.addEventListener('pointercancel', pup);
    root.addEventListener('pointerdown', (e) => e.stopPropagation());
    root.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });

    /* ------------------------------ teclado e controle ------------------------------ */
    const DIRS: Record<string, [number, number, 'left' | 'right' | 'up' | 'down']> = { left: [-1, 0, 'left'], right: [1, 0, 'right'], up: [0, -1, 'up'], down: [0, 1, 'down'] };
    const held = new Set<string>();
    let heldT = 0;
    const snapsNow = (): Pt[] => mech.snaps?.(ctx) ?? [];
    const snapIdx = (S: Pt[]): number => S.findIndex((p) => dist(p.x, p.y, ctx.px, ctx.py) < 2);
    const dirKey = (d: 'left' | 'right' | 'up' | 'down') => {
      kb = true;
      idle = 0;
      if (winT >= 0) return;
      if (mech.key?.(d, ctx)) return;
      const [dx, dy] = DIRS[d];
      const S = snapsNow();
      if (S.length) {
        // pula para o ponto de interesse mais próximo naquela direção (cone de ~75°)
        let best = -1;
        let bs = 1e9;
        S.forEach((p, i) => {
          const vx = p.x - ctx.px;
          const vy = p.y - ctx.py;
          const along = vx * dx + vy * dy;
          const side = Math.abs(vx * dy - vy * dx);
          if (along < 8 || side > along * 3.2) return;
          const sc = along + side * 1.8;
          if (sc < bs) (bs = sc), (best = i);
        });
        if (best >= 0) move(S[best].x, S[best].y);
        return;
      }
      move(ctx.px + dx * 10, ctx.py + dy * 10);
    };
    const tabKey = (back: boolean) => {
      kb = true;
      const S = snapsNow();
      if (!S.length) return;
      const i = snapIdx(S);
      const j = i < 0 ? 0 : (i + (back ? S.length - 1 : 1)) % S.length;
      move(S[j].x, S[j].y);
    };
    const KEYMAP: Record<string, string> = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', a: 'left', d: 'right', w: 'up', s: 'down', A: 'left', D: 'right', W: 'up', S: 'down' };
    const onKey = (e: KeyboardEvent) => {
      const isDown = e.type === 'keydown';
      const k = e.key;
      const dir = KEYMAP[k];
      const press = k === 'Enter' || k === ' ' || k === 'Spacebar';
      if (!dir && !press && k !== 'Escape' && k !== 'Tab' && k !== 'h' && k !== 'H') return;
      e.preventDefault();
      e.stopPropagation();
      if (ended) return;
      if (dir) {
        if (isDown) {
          if (!held.has(dir)) heldT = 0;
          held.add(dir);
          dirKey(dir as 'left');
        } else held.delete(dir);
      } else if (press) {
        if (isDown && !e.repeat) {
          kb = true;
          down(ctx.px, ctx.py);
        } else if (!isDown) up();
      } else if (!isDown) return;
      else if (k === 'Tab') tabKey(e.shiftKey);
      else if (k === 'Escape') {
        if (o.canClose !== false) finish(false);
      } else showHint(true);
    };
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('keyup', onKey, true);
    const pad = { b: [] as boolean[], rep: 0 };
    const pollPad = (dt: number) => {
      const gp = (navigator.getGamepads?.() ?? []).find((q) => q && q.connected);
      if (!gp) return;
      const B = (i: number) => !!gp.buttons[i]?.pressed;
      const edge = (i: number) => B(i) && !pad.b[i];
      const ax = Math.abs(gp.axes[0] ?? 0) > 0.25 ? gp.axes[0] : 0;
      const ay = Math.abs(gp.axes[1] ?? 0) > 0.25 ? gp.axes[1] : 0;
      if (ax || ay) {
        kb = true;
        idle = 0;
        const S = snapsNow();
        // analógico: movimento livre; com pontos de interesse ou tecla direta, vira "direcional" com repetição
        if (S.length || mech.key) {
          pad.rep -= dt;
          if (pad.rep <= 0) {
            pad.rep = 0.24;
            dirKey(Math.abs(ax) > Math.abs(ay) ? (ax > 0 ? 'right' : 'left') : ay > 0 ? 'down' : 'up');
          }
        } else move(ctx.px + ax * 520 * dt, ctx.py + ay * 520 * dt);
      } else if (!B(12) && !B(13) && !B(14) && !B(15)) pad.rep = 0;
      (['up', 'down', 'left', 'right'] as const).forEach((d, i) => {
        if (edge(12 + i)) {
          pad.rep = 0.34;
          dirKey(d);
        } else if (B(12 + i)) {
          pad.rep -= dt;
          if (pad.rep <= 0) {
            pad.rep = 0.16;
            dirKey(d);
          }
        }
      });
      if (edge(0)) {
        kb = true;
        down(ctx.px, ctx.py);
      } else if (!B(0) && pad.b[0]) up();
      if (edge(1) && o.canClose !== false) finish(false);
      if (edge(3) || edge(2)) showHint(true);
      pad.b = gp.buttons.map((q) => q.pressed);
    };

    /* ------------------------------ dica (mãozinha) e modo automático ------------------------------ */
    let ghost: { g: Gesture; t: number; from: Pt } | null = null;
    const showHint = (count: boolean) => {
      if (winT >= 0) return;
      const gs = mech.hint(ctx);
      if (!gs || gs.t === 'wait') return;
      ghost = { g: gs, t: 0, from: { x: gs.t === 'drag' ? gs.path[0].x + 60 : gs.x + 70, y: (gs.t === 'drag' ? gs.path[0].y : gs.y) + 90 } };
      if (count) hints++;
      idle = 0;
    };
    hintBtn.addEventListener('click', () => showHint(true));
    root.querySelector('.mg-x')?.addEventListener('click', () => finish(false));
    let auto = false;
    let au: { g: Gesture; t: number; dur: number; from: Pt; down: boolean } | null = null;
    const stepAuto = (dt: number) => {
      if (winT >= 0) return;
      if (!au) {
        const gs = mech.hint(ctx);
        if (!gs) return;
        const L = gs.t === 'drag' ? gs.path.reduce((s, p, i) => (i ? s + dist(p.x, p.y, gs.path[i - 1].x, gs.path[i - 1].y) : 0), 0) : 0;
        au = { g: gs, t: 0, dur: gs.t === 'wait' ? gs.ms / 1000 : gs.t === 'hold' ? 0.5 + gs.ms / 1000 / 0.42 : gs.t === 'tap' ? 0.42 : 0.5 + L / 900, from: { x: ctx.px, y: ctx.py }, down: false };
      }
      au.t += dt;
      const k = Math.min(1, au.t / au.dur);
      if (au.g.t !== 'wait') {
        const p = gestureAt(au.g, k, au.from);
        move(p.x, p.y);
        if (p.press && !au.down) {
          au.down = true;
          down(p.x, p.y);
        } else if (!p.press && au.down) {
          au.down = false;
          up();
        }
      }
      if (k >= 1) {
        if (au.down) up();
        au = null;
      }
    };

    /* ------------------------------ dica de teclado para o teste automático ------------------------------ */
    let kSig = '';
    let kIdx = 1;
    const keyStep = (): { k: string; n?: number; ms?: number } | null => {
      if (winT >= 0 || ended) return null;
      const kh = mech.keyHint?.(ctx);
      if (kh) return kh === 'wait' || kh === 'tap' ? { k: kh } : kh === 'tab' ? { k: 'Tab', n: 1 } : kh === 'press' ? { k: 'down' } : kh === 'release' ? { k: 'up' } : { k: 'Arrow' + kh[0].toUpperCase() + kh.slice(1) };
      const gs = mech.hint(ctx);
      if (!gs || gs.t === 'wait') return { k: 'wait' };
      let tg: Pt;
      let act: string;
      if (gs.t === 'drag') {
        const sig = gs.path.length + ':' + Math.round(gs.path[0].x) + ':' + Math.round(gs.path[0].y);
        if (sig !== kSig || !ctx.pressed) (kSig = sig), (kIdx = 1);
        if (!ctx.pressed) (tg = gs.path[0]), (act = 'down');
        else {
          if (kIdx >= gs.path.length) return { k: 'up' };
          tg = gs.path[kIdx];
          act = 'next';
        }
      } else (tg = gs), (act = gs.t === 'hold' ? 'hold' : 'tap');
      const S = snapsNow();
      const near = S.reduce((b, p, i) => (dist(p.x, p.y, tg.x, tg.y) < dist(S[b]?.x ?? 1e9, S[b]?.y ?? 1e9, tg.x, tg.y) ? i : b), 0);
      const done = () => {
        if (act === 'next') {
          kIdx++;
          return kIdx >= (gs as { path: Pt[] }).path.length ? { k: 'up' } : keyStep();
        }
        return act === 'hold' ? { k: 'hold', ms: (gs as { ms: number }).ms } : { k: act };
      };
      if (S.length && dist(S[near].x, S[near].y, tg.x, tg.y) < 46) {
        const i = snapIdx(S);
        if (i === near) return done();
        const n = i < 0 ? 1 : (near - i + S.length) % S.length;
        return { k: 'Tab', n: i < 0 ? 1 : n };
      }
      const dx = tg.x - ctx.px;
      const dy = tg.y - ctx.py;
      if (Math.abs(dx) > 5.5) return { k: dx > 0 ? 'ArrowRight' : 'ArrowLeft', n: Math.max(1, Math.round(Math.abs(dx) / 10)) };
      if (Math.abs(dy) > 5.5) return { k: dy > 0 ? 'ArrowDown' : 'ArrowUp', n: Math.max(1, Math.round(Math.abs(dy) / 10)) };
      return done();
    };

    /* ------------------------------ laço ------------------------------ */
    let last = performance.now();
    let raf = 0;
    let demoT = o.demo ?? diff < 3 ? 0.9 : -1;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      ctx.t += dt;
      pollPad(dt);
      // tecla de direção segurada (movimento livre): acelera depois de um instante
      if (held.size && !snapsNow().length && !mech.key) {
        heldT += dt;
        if (heldT > 0.22) {
          let dx = 0;
          let dy = 0;
          held.forEach((d) => ((dx += DIRS[d][0]), (dy += DIRS[d][1])));
          const sp = Math.min(520, 200 + (heldT - 0.22) * 700);
          if (dx || dy) move(ctx.px + dx * sp * dt, ctx.py + dy * sp * dt);
        }
      }
      if (auto) stepAuto(dt);
      if (winT < 0) {
        mech.update?.(dt, ctx);
        idle += dt;
        if (demoT > 0 && (demoT -= dt) <= 0) showHint(false);
        if (!ghost && !auto && idle > (diff === 1 ? 8 : diff === 2 ? 12 : 18)) showHint(true);
        hintBtn.classList.toggle('pulse', idle > 5 && !ghost);
      } else {
        winT += dt;
        if (winT > 1.15) finish(true);
      }
      // desenho
      g.setTransform(cv.width / W, 0, 0, cv.width / W, 0, 0);
      shake = Math.max(0, shake - dt);
      if (shake > 0) g.translate(Math.sin(ctx.t * 70) * shake * 22, 0);
      backdrop(g, W, H, theme, ctx.t);
      g.save();
      mech.draw(g, ctx);
      g.restore();
      // progresso (pontinhos)
      if (prog >= 0) {
        const n = 5;
        for (let i = 0; i < n; i++) {
          g.beginPath();
          g.arc(W / 2 + (i - (n - 1) / 2) * 26, 22, 8, 0, TAU);
          g.fillStyle = prog * n > i + 0.5 || prog >= 1 ? '#7dff9a' : 'rgba(255,255,255,.25)';
          g.fill();
          g.lineWidth = 2.5;
          g.strokeStyle = INK;
          g.stroke();
        }
      }
      // partículas
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i];
        p.l -= dt;
        if (p.l <= 0) {
          parts.splice(i, 1);
          continue;
        }
        p.vy += 600 * dt * (p.m > 1 ? 1 : 0.3);
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.r += dt * 6;
        g.save();
        g.globalAlpha = Math.min(1, (p.l / p.m) * 1.6);
        g.translate(p.x, p.y);
        g.rotate(p.r);
        g.fillStyle = p.c;
        if (p.m > 1) g.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2);
        else {
          g.beginPath();
          g.arc(0, 0, p.s / 2, 0, TAU);
          g.fill();
        }
        g.restore();
      }
      // mãozinha da dica
      if (ghost && winT < 0) {
        ghost.t += dt;
        const dur = ghost.g.t === 'drag' ? 1.9 : 1.3;
        const k = (ghost.t % dur) / dur;
        const p = gestureAt(ghost.g, k, ghost.from);
        if (ghost.g.t === 'drag') {
          g.save();
          g.setLineDash([10, 12]);
          g.lineWidth = 5;
          g.lineCap = 'round';
          g.strokeStyle = 'rgba(255,255,255,.55)';
          g.beginPath();
          ghost.g.path.forEach((q, i) => (i ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y)));
          g.stroke();
          g.restore();
        }
        hand(g, p.x, p.y, p.press, 0.92);
        if (ghost.t > dur * 2) ghost = null;
      }
      // cursor do teclado/controle
      if ((kb || auto) && winT < 0) hand(g, ctx.px, ctx.py, ctx.pressed ? 1 : 0);
    };
    raf = requestAnimationFrame(frame);

    function finish(ok: boolean): void {
      if (ended) return;
      ended = true;
      hook.done = true;
      hook.ok = ok;
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('keyup', onKey, true);
      window.removeEventListener('resize', fit);
      root.classList.add('out');
      const w = window as unknown as { __mg?: TestHook };
      setTimeout(() => {
        root.remove();
        if (w.__mg === hook) delete w.__mg;
      }, 230);
      resolve({ id: def.id, ok, time: Math.round((performance.now() - t0) / 100) / 10, hints });
    }
    const cl = (p: Pt): Pt => toClient(p);
    const hook: TestHook = {
      id: def.id,
      done: false,
      ok: false,
      hint: () => {
        if (winT >= 0 || ended) return null;
        const gs = mech.hint(ctx);
        if (!gs) return { t: 'wait', ms: 60 };
        if (gs.t === 'drag') return { t: 'drag', path: gs.path.map(cl) };
        if (gs.t === 'wait') return gs;
        return { ...gs, ...cl(gs) };
      },
      key: keyStep,
      auto: (on) => {
        auto = on;
        au = null;
        if (!on && ctx.pressed) up();
      },
      close: () => finish(false),
    };
    (window as unknown as { __mg?: TestHook }).__mg = hook;
    try {
      o.say?.(def.say());
    } catch {
      /* sem voz */
    }
  });
}
