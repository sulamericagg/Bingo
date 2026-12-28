/* Riscar por cima de uma foto: risco, seta e círculo (print do teste na revisão). Devolve um JPEG. */
import { sicon } from './sicons';

type Tool = 'pen' | 'arrow' | 'ring';
interface Stroke {
  k: Tool;
  c: string;
  p: [number, number][];
}
const COLORS = ['#ff2d3f', '#ffd21f', '#ffffff', '#27c3ff'];

function draw(x: CanvasRenderingContext2D, s: Stroke, w: number): void {
  const a = s.p[0];
  const b = s.p[s.p.length - 1];
  const lw = Math.max(4, w / 170);
  const path = () => {
    x.beginPath();
    if (s.k === 'pen') {
      x.moveTo(a[0], a[1]);
      for (const p of s.p) x.lineTo(p[0], p[1]);
      if (s.p.length === 1) x.lineTo(a[0] + 0.1, a[1]);
    } else if (s.k === 'ring') x.ellipse((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.abs(a[0] - b[0]) / 2, Math.abs(a[1] - b[1]) / 2, 0, 0, Math.PI * 2);
    else {
      const g = Math.atan2(b[1] - a[1], b[0] - a[0]);
      const h = Math.min(lw * 6, Math.hypot(b[0] - a[0], b[1] - a[1]) * 0.6);
      x.moveTo(a[0], a[1]);
      x.lineTo(b[0], b[1]);
      for (const d of [2.55, -2.55]) {
        x.moveTo(b[0], b[1]);
        x.lineTo(b[0] + Math.cos(g + d) * h, b[1] + Math.sin(g + d) * h);
      }
    }
    x.stroke();
  };
  x.lineCap = x.lineJoin = 'round';
  // contorno escuro: aparece em cima de qualquer cor
  x.strokeStyle = 'rgba(0,0,0,.55)';
  x.lineWidth = lw * 1.7;
  path();
  x.strokeStyle = s.c;
  x.lineWidth = lw;
  path();
}

export interface MarkText {
  pen: string;
  arrow: string;
  ring: string;
  undo: string;
  cancel: string;
  ok: string;
}

export function markImage(host: HTMLElement, img: HTMLCanvasElement, tx: MarkText): Promise<Blob | null> {
  return new Promise((done) => {
    const el = document.createElement('div');
    el.className = 'rv-mark';
    el.setAttribute('data-touch-ignore', '');
    el.innerHTML = `<div class="rv-mtools"><button data-k="pen" class="on" aria-label="${tx.pen}">${sicon('pen', 20)}</button><button data-k="arrow" aria-label="${tx.arrow}"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M4 20L20 4M20 4h-8M20 4v8"/></svg></button><button data-k="ring" aria-label="${tx.ring}"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.4"><circle cx="12" cy="12" r="8"/></svg></button><button data-u aria-label="${tx.undo}">${sicon('undo', 20)}</button></div>
      <div class="rv-mstage"></div>
      <div class="rv-mtools">${COLORS.map((c, i) => `<button class="rv-col${i ? '' : ' on'}" data-c="${c}" style="--c:${c}" aria-label="${c}"></button>`).join('')}<button data-x aria-label="${tx.cancel}">${sicon('close', 20)}</button><button data-ok class="rv-go" aria-label="${tx.ok}">${sicon('check', 22)}</button></div>`;
    const cv = document.createElement('canvas');
    cv.width = img.width;
    cv.height = img.height;
    cv.style.aspectRatio = `${img.width}/${img.height}`;
    el.querySelector('.rv-mstage')!.appendChild(cv);
    const x = cv.getContext('2d')!;
    const all: Stroke[] = [];
    let cur: Stroke | null = null;
    let k: Tool = 'pen';
    let c = COLORS[0];
    const paint = () => {
      x.drawImage(img, 0, 0);
      for (const s of all) draw(x, s, cv.width);
    };
    paint();
    const at = (e: PointerEvent): [number, number] => {
      const r = cv.getBoundingClientRect();
      return [((e.clientX - r.left) / r.width) * cv.width, ((e.clientY - r.top) / r.height) * cv.height];
    };
    cv.addEventListener('pointerdown', (e) => {
      cv.setPointerCapture(e.pointerId);
      all.push((cur = { k, c, p: [at(e)] }));
      paint();
    });
    cv.addEventListener('pointermove', (e) => {
      if (!cur) return;
      if (cur.k === 'pen') cur.p.push(at(e));
      else cur.p[1] = at(e);
      paint();
    });
    const up = () => (cur = null);
    cv.addEventListener('pointerup', up);
    cv.addEventListener('pointercancel', up);
    const end = (b: Blob | null) => {
      el.remove();
      done(b);
    };
    el.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('button');
      if (!b) return;
      if (b.dataset.k || b.dataset.c) {
        if (b.dataset.k) k = b.dataset.k as Tool;
        else c = b.dataset.c!;
        const same = b.dataset.k ? '[data-k]' : '[data-c]';
        el.querySelectorAll(same).forEach((o) => o.classList.toggle('on', o === b));
      } else if (b.hasAttribute('data-u')) {
        all.pop();
        paint();
      } else if (b.hasAttribute('data-x')) end(null);
      else cv.toBlob((o) => end(o), 'image/jpeg', 0.9);
    });
    host.appendChild(el);
  });
}
