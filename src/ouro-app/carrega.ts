/* CARREGAMENTO — a logo, a rodovia passando à noite e o ponteiro subindo com o progresso de verdade, com uma dica.
 * Só transform e opacity: continua andando liso mesmo enquanto o aparelho monta a estrada. Usada na entrada do
 * aplicativo e na entrada da viagem (troca/conteudo.ts). */
import { t } from '../i18n';
import logo from './arte/logo.webp';
import pista from './arte/pista.webp';
import { esc } from './pecas';
import './carrega.css';

const dicas = (): string[] => [
  t('otapp.tip.1', 'Desceu a serra? Use o freio motor. O freio comum esquenta e perde força.'),
  t('otapp.tip.2', 'Faixa amarela contínua do seu lado: não ultrapasse.'),
  t('otapp.tip.3', 'Carga batida vale menos. Freie cedo e sem tranco.'),
  t('otapp.tip.4', 'Pneu careca escorrega na chuva. Olhe o desgaste antes de sair.'),
  t('otapp.tip.5', 'À noite, baixe o farol quando vier alguém de frente.'),
  t('otapp.tip.6', 'Para dar ré, olhe os espelhos e vire o volante bem pouco.'),
];
let vez = Math.floor(Math.random() * 6);

// a logo e a pista já ficam prontas na memória: a tela nunca abre sem elas
for (const u of [logo, pista]) {
  const i = new Image();
  i.src = u;
  void i.decode?.().catch(() => {});
}
const A0 = -120;
const A1 = 120;
/** ponto no mostrador: `k` 0..1, raio */
const pt = (k: number, r: number): string => {
  const a = ((A0 + (A1 - A0) * k) * Math.PI) / 180;
  return `${(60 + Math.sin(a) * r).toFixed(1)} ${(60 - Math.cos(a) * r).toFixed(1)}`;
};
const mostrador = (): string => {
  let s = `<path class="arco" d="M${pt(0, 52)}A52 52 0 1 1 ${pt(1, 52)}"/><path class="fim" d="M${pt(0.8, 52)}A52 52 0 0 1 ${pt(1, 52)}"/>`;
  for (let i = 0; i <= 20; i++) s += `<path class="${i % 4 ? 'p' : 'g'}" d="M${pt(i / 20, 48)}L${pt(i / 20, i % 4 ? 44 : 40)}"/>`;
  for (let i = 0; i <= 5; i++) {
    const [x, y] = pt(i / 5, 31).split(' ');
    s += `<text x="${x}" y="${y}">${i * 20}</text>`;
  }
  return `<svg viewBox="0 0 120 112" aria-hidden="true">${s}</svg>`;
};

export interface Tela {
  el: HTMLElement;
  set(k: number): void;
  open(): void;
}
export function carrega(host: HTMLElement): Tela {
  const el = document.createElement('div');
  el.className = 'oa-carga';
  el.setAttribute('role', 'progressbar');
  const d = dicas();
  el.innerHTML = `<div class="ceu"></div><div class="chao"><div class="plano"><i style="background-image:url(${pista})"></i></div></div><div class="farol"></div>
    <div class="marca"><img src="${logo}" alt="Ouro Truck" draggable="false" decoding="sync"><div class="luz" style="-webkit-mask-image:url(${logo});mask-image:url(${logo})"><i></i></div></div>
    <div class="pe"><p>${esc(d[vez++ % d.length])}</p><div class="relogio">${mostrador()}<div class="pont"></div><b><span>0</span>%</b></div></div>`;
  host.appendChild(el);
  const pont = el.querySelector<HTMLElement>('.pont')!;
  const num = el.querySelector('b span')!;
  let k0 = -1;
  const set = (k: number): void => {
    // o ponteiro nunca volta
    k = Math.max(k0, Math.min(1, k));
    if (k === k0) return;
    k0 = k;
    pont.style.transform = `rotate(${(A0 + (A1 - A0) * k).toFixed(1)}deg)`;
    num.textContent = String(Math.round(k * 100));
    el.setAttribute('aria-valuenow', num.textContent);
  };
  set(0);
  return {
    el,
    set,
    open: () => {
      set(1);
      el.classList.add('sai');
      setTimeout(() => el.remove(), 480);
    },
  };
}
