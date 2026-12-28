/* ============================================================
 *  BLOOP PINK — minigames dos provadores.
 *  PERFUME: borrifar nas fitinhas (cada frasco revela a família: florido, frutado, doce,
 *  fresco, amadeirado, talquinho). Com cliente esperando ("quero um cheiro ___"), leve a
 *  fitinha certa ao nariz dela → ela ama e leva o perfume. Sozinho: brincar de cheirar.
 *  UNHAS: mão com 5 unhas, paleta de esmaltes; tocar na cor e nas unhas pinta com
 *  pincel. A cliente pede uma cor → pinte as 5 da cor dela.
 *  Clientes sem ajuda também provam: borrifam dois, não gostam de um, amam o outro.
 * ============================================================ */
import { t } from '../../i18n';
import { sfx } from '../../audio';
import { PRODUCTS, PROD, type Product } from './catalog';
import { ic } from './icons';
import { thumbUrl } from './thumb';

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
/** famílias de cheiro (ícone + nome + cor da névoa) */
export const FAMS = [
  { icon: 'flowers', k: 'floral', c: '#ff9ac4', get name() { return t('pink.fam.0', 'Florido'); } },
  { icon: 'apple', k: 'fruit', c: '#ff8a4a', get name() { return t('pink.fam.1', 'Frutado'); } },
  { icon: 'candy', k: 'sweet', c: '#ff5fa2', get name() { return t('pink.fam.2', 'Docinho'); } },
  { icon: 'splash', k: 'fresh', c: '#5ac8f0', get name() { return t('pink.fam.3', 'Fresquinho'); } },
  { icon: 'tree', k: 'wood', c: '#a8743c', get name() { return t('pink.fam.4', 'Amadeirado'); } },
  { icon: 'cloud', k: 'powder', c: '#b8a0f0', get name() { return t('pink.fam.5', 'Talquinho'); } },
];
export function famOf(p: Product): number {
  return Math.max(0, FAMS.findIndex((f) => f.k === p.fam));
}
export const NAIL_COLS = ['#ff5fa2', '#e8336f', '#b48cff', '#7fd1c7', '#ffd34a', '#ff8a3a', '#6aa8ff', '#2a2530'];

export interface TestResult {
  ok: boolean;
  /** produto escolhido (perfume entregue / esmalte da cor) */
  p: Product | null;
}

/** gotinhas do borrifo e reação (pétala, coração…) num canvas por cima do painel */
class Mist {
  private ps: { x: number; y: number; vx: number; vy: number; r: number; t: number; life: number; c: string; k: number }[] = [];
  private raf = 0;
  private last = 0;
  constructor(private cv: HTMLCanvasElement) {}
  spray(x: number, y: number, tx: number, ty: number, c: string): void {
    const n = 46;
    for (let i = 0; i < n; i++) {
      const s = 0.75 + Math.random() * 0.6;
      const a = (Math.random() - 0.5) * 0.7;
      const dx = tx - x;
      const dy = ty - y;
      this.ps.push({ x, y, vx: (dx * Math.cos(a) - dy * Math.sin(a)) * s * 2.6, vy: (dx * Math.sin(a) + dy * Math.cos(a)) * s * 2.6, r: 3 + Math.random() * 7, t: -Math.random() * 0.22, life: 0.55 + Math.random() * 0.5, c, k: 0 });
    }
    this.go();
  }
  hearts(x: number, y: number, c: string): void {
    for (let i = 0; i < 16; i++) this.ps.push({ x, y, vx: (Math.random() - 0.5) * 220, vy: -90 - Math.random() * 170, r: 7 + Math.random() * 7, t: -Math.random() * 0.2, life: 1.1, c: i % 3 ? '#ff3f82' : c, k: 1 });
    this.go();
  }
  private go(): void {
    if (this.raf) return;
    this.last = performance.now();
    const f = (now: number) => {
      const dt = Math.min(0.05, (now - this.last) / 1000);
      this.last = now;
      const x = this.cv.getContext('2d')!;
      x.clearRect(0, 0, this.cv.width, this.cv.height);
      this.ps = this.ps.filter((p) => p.t < p.life);
      for (const p of this.ps) {
        p.t += dt;
        if (p.t < 0) continue;
        const k = p.t / p.life;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.k) p.vy += 220 * dt;
        else {
          p.vx *= 1 - dt * 4.5;
          p.vy *= 1 - dt * 4.5;
        }
        x.globalAlpha = p.k ? 1 - k : (1 - k) * 0.4;
        x.fillStyle = p.c;
        const r = p.k ? p.r : p.r * (0.6 + k * 2.4);
        x.beginPath();
        if (p.k) {
          x.moveTo(p.x, p.y + r * 0.9);
          x.bezierCurveTo(p.x - r * 1.6, p.y - r * 0.2, p.x - r * 0.8, p.y - r * 1.2, p.x, p.y - r * 0.35);
          x.bezierCurveTo(p.x + r * 0.8, p.y - r * 1.2, p.x + r * 1.6, p.y - r * 0.2, p.x, p.y + r * 0.9);
        } else x.arc(p.x, p.y, r, 0, 7);
        x.fill();
      }
      x.globalAlpha = 1;
      this.raf = this.ps.length && this.cv.isConnected ? requestAnimationFrame(f) : 0;
    };
    this.raf = requestAnimationFrame(f);
  }
}

/**
 * PERFUME: 4 frascos de verdade (foto 3D) e 4 fitinhas. 1º toque borrifa (névoa) e a fitinha
 * mostra a família; 2º toque leva a fitinha para a cliente cheirar — ela reage na hora.
 */
export function perfumeGame(host: { panel(h: string): HTMLDivElement; closePanel(): void }, stocked: string[], want: number | null, done: (r: TestResult | null) => void): void {
  const base = PRODUCTS.filter((p) => p.cat === 'splash' || p.cat === 'perfume');
  const pool = stocked.map((id) => PROD[id]).filter((p) => p && (p.cat === 'perfume' || p.cat === 'splash'));
  // 4 famílias diferentes; a pedida sempre aparece. Prefere frascos de perfume e o que a loja tem
  const fams = [0, 1, 2, 3, 4, 5].filter((f) => f !== want).sort(() => Math.random() - 0.5);
  if (want !== null) fams.unshift(want);
  const list: Product[] = [];
  for (const f of fams) {
    if (list.length === 4) break;
    const c = pool.filter((p) => famOf(p) === f);
    const all = base.filter((p) => famOf(p) === f && p.cat === 'perfume');
    const p = c[Math.floor(Math.random() * c.length)] ?? all[Math.floor(Math.random() * all.length)] ?? base.find((q) => famOf(q) === f);
    if (p) list.push(p);
  }
  list.sort(() => Math.random() - 0.5);
  const sprayed = new Set<number>();
  let tries = 0;
  let over = false;
  const d = host.panel(`<div class="pk-tg perf"><canvas class="fx"></canvas><h2>${ic('perfume', 30)}${esc(t('pink.tg.perfume', 'Provador de perfume'))}</h2>
    ${want !== null ? `<div class="ask"><span class="nose">${ic('smile', 38)}</span><span>${esc(t('pink.tg.wantSmell', 'Quero um cheiro...'))}</span><b>${ic(FAMS[want].icon, 30)}${esc(FAMS[want].name)}</b></div>` : `<div class="ask"><span class="nose">${ic('smile', 34)}</span><span>${esc(t('pink.tg.free', 'Borrife nas fitinhas e descubra o cheiro!'))}</span></div>`}
    <div class="bottles">${list
      .map(
        (p, i) => `<div class="bt" data-i="${i}" role="button" tabindex="0" aria-label="${esc(p.name)}"><div class="ph"><img src="${thumbUrl(p, true)}" alt=""></div><div class="strip" style="--c:${p.color}"><span class="fam">${ic(FAMS[famOf(p)].icon, 26)}</span></div><div class="nm">${esc(p.name)}</div><div class="fn">${esc(FAMS[famOf(p)].name)}</div></div>`,
      )
      .join('')}</div>
    <button class="pk-x" data-a="x" aria-label="${esc(t('pink.close', 'Fechar'))}">${ic('close', 22)}</button></div>`);
  const cv = d.querySelector('canvas.fx') as HTMLCanvasElement;
  const box = d.querySelector('.pk-tg') as HTMLElement;
  const fit = () => {
    cv.width = box.clientWidth;
    cv.height = box.clientHeight;
  };
  fit();
  const mist = new Mist(cv);
  const nose = d.querySelector('.nose') as HTMLElement;
  const at = (el: Element, kx: number, ky: number): [number, number] => {
    const a = box.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    const s = box.clientWidth / (a.width || 1);
    return [(r.left - a.left + r.width * kx) * s, (r.top - a.top + r.height * ky) * s];
  };
  d.querySelectorAll<HTMLElement>('.bt').forEach((el) =>
    el.addEventListener('click', () => {
      if (over) return;
      const i = +el.dataset.i!;
      const p = list[i];
      const fam = FAMS[famOf(p)];
      if (!sprayed.has(i)) {
        sprayed.add(i);
        fit();
        sfx.play('spray');
        el.classList.add('sprayed');
        el.querySelector('img')!.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.04,.93)', offset: 0.3 }, { transform: 'scale(1)' }], { duration: 260, easing: 'ease-out' });
        const [x, y] = at(el.querySelector('.ph')!, 0.5, 0.1);
        const [tx, ty] = at(el.querySelector('.strip')!, 0.5, 0.35);
        mist.spray(x, y, tx, ty, fam.c);
        if (want === null) {
          sfx.play('sparkle', { db: -8 });
          if (sprayed.size === list.length) {
            const [nx, ny] = at(nose, 0.5, 0.5);
            mist.hearts(nx, ny, fam.c);
          }
        }
        return;
      }
      // fitinha até o nariz da cliente
      const strip = el.querySelector('.strip') as HTMLElement;
      const [sx, sy] = at(strip, 0.5, 0.3);
      const [nx, ny] = at(nose, 0.5, 0.5);
      over = true;
      sfx.play('tap');
      strip.style.zIndex = '4';
      const an = strip.animate([{ transform: 'none' }, { transform: `translate(${nx - sx}px,${ny - sy + 18}px) rotate(-24deg)`, offset: 0.45 }, { transform: `translate(${nx - sx}px,${ny - sy + 12}px) rotate(-14deg)`, offset: 0.75 }, { transform: 'none' }], { duration: 900, easing: 'ease-in-out' });
      an.onfinish = () => {
        strip.style.zIndex = '';
        const ok = want === null || famOf(p) === want;
        nose.innerHTML = ic(ok ? 'love' : 'sad', 38);
        nose.animate(ok ? [{ transform: 'scale(1)' }, { transform: 'scale(1.5)' }, { transform: 'scale(1)' }] : [{ transform: 'rotate(0)' }, { transform: 'rotate(-16deg)' }, { transform: 'rotate(16deg)' }, { transform: 'rotate(0)' }], { duration: 420 });
        if (ok) mist.hearts(nx, ny, fam.c);
        sfx.play(ok ? 'goal' : 'wrong');
        if (want === null) {
          over = false;
          return;
        }
        if (!ok) el.classList.add('no');
        if (ok || ++tries >= 2) window.setTimeout(() => d.isConnected && (host.closePanel(), done({ ok, p })), ok ? 1000 : 700);
        else {
          over = false;
          window.setTimeout(() => (nose.innerHTML = ic('smile', 38)), 700);
        }
      };
    }),
  );
  d.querySelector('[data-a=x]')!.addEventListener('click', () => {
    host.closePanel();
    done(want === null ? { ok: sprayed.size >= 2, p: null } : null);
  });
}

/** unhas: pinte as 5 unhas (com cliente: da cor que ela pediu) */
export function nailsGame(host: { panel(h: string): HTMLDivElement; closePanel(): void }, want: string | null, done: (r: TestResult | null) => void): void {
  let col = NAIL_COLS[0];
  const nails: (string | null)[] = [null, null, null, null, null];
  // dedos: posições/tamanhos (mão de frente, polegar à esquerda)
  const F = [
    { x: 14, y: 104, w: 26, h: 30, r: -40 },
    { x: 51, y: 42, w: 26, h: 32, r: -6 },
    { x: 79, y: 30, w: 26, h: 33, r: 0 },
    { x: 109, y: 38, w: 25, h: 31, r: 6 },
    { x: 140, y: 64, w: 22, h: 28, r: 14 },
  ];
  const skin = 'M44 210 C40 170 30 150 14 128 C6 116 18 100 32 110 L52 128 L54 60 C54 44 74 44 74 60 L76 112 L80 48 C80 32 104 32 104 48 L106 110 L110 56 C110 40 134 40 134 56 L134 116 L140 80 C142 64 164 66 162 84 L156 150 C152 180 150 196 148 210 Z';
  // mão com volume: luz de cima à esquerda, sombra entre os dedos, dobrinhas e manga; unha com brilho por cima
  const hand = `<svg viewBox="0 0 190 220" class="hand"><defs>
      <linearGradient id="pkh-s" x1=".1" y1="0" x2=".9" y2="1"><stop offset="0" stop-color="#ffe9d8"/><stop offset=".5" stop-color="#f8c9a8"/><stop offset="1" stop-color="#dc9572"/></linearGradient>
      <linearGradient id="pkh-m" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffc4dd"/><stop offset="1" stop-color="#e0578f"/></linearGradient>
      <clipPath id="pkh-c"><path d="${skin}"/></clipPath></defs>
    <ellipse cx="100" cy="206" rx="66" ry="9" fill="#5a1840" opacity=".18"/>
    <path d="${skin}" fill="url(#pkh-s)"/>
    <g clip-path="url(#pkh-c)" fill="none" stroke-linecap="round">
      <g stroke="#c27a58" stroke-width="9" opacity=".34"><path d="M75 62v58M106 52v64M136 62v58M54 66v64M163 88l-7 66c-4 28-6 40-8 56"/></g>
      <g stroke="#fff6ee" stroke-width="5" opacity=".7"><path d="M58 62v44M84 50v50M114 58v46M144 82l-3 34M16 118c10 12 22 26 28 46"/></g>
      <g stroke="#b86f50" stroke-width="2" opacity=".55"><path d="M59 92q6 4 13 0M85 86q8 4 16 0M115 90q8 4 15 0M142 106q7 4 14 1M32 130q4-6 11-8M70 150c16 12 48 14 74 0M74 176c14-4 30-14 36-28"/></g>
      <path d="M36 196c34 10 84 10 118 0v26H36z" fill="url(#pkh-m)" stroke="none"/><path d="M40 199c32 8 80 8 110 0" stroke="#fff" stroke-width="3.5" opacity=".75"/>
    </g>
    <path d="${skin}" fill="none" stroke="#5a2438" stroke-width="3" stroke-linejoin="round"/>
    ${F.map((f, i) => {
      const cx = f.x + f.w / 2;
      const cy = f.y + f.h / 2;
      const rot = `rotate(${f.r} ${cx} ${cy})`;
      return `<ellipse cx="${cx}" cy="${cy + 1.5}" rx="${f.w / 2 + 1.5}" ry="${f.h / 2 + 1.5}" transform="${rot}" fill="#b86f50" opacity=".5"/><ellipse class="nail" data-n="${i}" cx="${cx}" cy="${cy}" rx="${f.w / 2}" ry="${f.h / 2}" transform="${rot}" fill="#ffe6e0" stroke="#c89a8a" stroke-width="2.5"/><path d="M${cx - f.w * 0.2} ${cy + f.h * 0.18}q-3-${f.h * 0.28} ${f.w * 0.12}-${f.h * 0.46}" transform="${rot}" fill="none" stroke="#fff" stroke-width="3.6" stroke-linecap="round" opacity=".85" pointer-events="none"/>`;
    }).join('')}</svg>`;
  const d = host.panel(`<div class="pk-tg nails"><h2>${ic('nails', 30)}${esc(t('pink.tg.nails', 'Mesa de unhas'))}</h2>
    <div class="ask">${want ? `${ic('smile', 28)}<span>${esc(t('pink.tg.wantColor', 'Quero esta cor!'))}</span><i class="dot" style="background:${want}"></i>` : `${ic('nails', 24)}<span>${esc(t('pink.tg.paint', 'Escolha a cor e toque nas unhas!'))}</span>`}</div>
    <div class="nwrap">${hand}<div class="pal">${NAIL_COLS.map((c, i) => `<button class="bot${i === 0 ? ' on' : ''}" data-c="${c}" style="--c:${c}" aria-label="${c}"><i></i></button>`).join('')}</div></div>
    <div class="pk-row"><button class="pk-b g" data-a="ok" disabled>${ic('check', 24)}${esc(t('pink.tg.ready', 'Pronto!'))}</button><button class="pk-b w" data-a="x">${ic('close', 22)}</button></div></div>`);
  const ok = d.querySelector('[data-a=ok]') as HTMLButtonElement;
  d.querySelectorAll<HTMLElement>('.bot').forEach((b) =>
    b.addEventListener('click', () => {
      col = b.dataset.c!;
      d.querySelectorAll('.bot').forEach((x) => x.classList.toggle('on', x === b));
      sfx.play('tap');
    }),
  );
  d.querySelectorAll<SVGElement>('.nail').forEach((n) =>
    n.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      const i = +n.dataset.n!;
      nails[i] = col;
      n.setAttribute('fill', col);
      n.setAttribute('stroke', '#3a0d2a');
      n.animate([{ opacity: 0.3 }, { opacity: 1 }], { duration: 260 });
      sfx.play('brush');
      if (nails.every((x) => x)) {
        ok.disabled = false;
        if (!want) sfx.play('sparkle');
      }
    }),
  );
  d.querySelector('[data-a=x]')!.addEventListener('click', () => {
    host.closePanel();
    done(null);
  });
  ok.addEventListener('click', () => {
    const good = want ? nails.every((x) => x === want) : true;
    sfx.play(good ? 'goal' : 'wrong');
    host.closePanel();
    // esmalte "da cor": o que a loja vende com cor mais parecida
    const target = want ?? nails[2]!;
    const pol = PRODUCTS.filter((p) => p.shape === 'polish');
    let best: Product | null = null;
    let bd = 1e9;
    for (const p of pol) {
      const dd = colDist(p.color, target);
      if (dd < bd) {
        bd = dd;
        best = p;
      }
    }
    done({ ok: good, p: best });
  });
}
function colDist(a: string, b: string): number {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  let s = 0;
  for (const sh of [16, 8, 0]) s += Math.abs(((pa >> sh) & 255) - ((pb >> sh) & 255));
  return s;
}
