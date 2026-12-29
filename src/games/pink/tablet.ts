/* ============================================================
 *  BLOOP PINK — o TABLET: "site" do portal do franqueado.
 *  Abas: Pedidos, Móveis, Reforma, Equipe, Preços, Relatórios, Licenças, Coleção, Upgrades.
 *  Às vezes "dá BO": carrega devagar, cai por um tempinho, ou o pedido vem errado.
 * ============================================================ */
import { fmt, t } from '../../i18n';
import { sfx } from '../../audio';
import { brandCanvas, brandSite } from './brand';
import { CAT, CATS, demand, money, PRODUCTS, PROD, seasonAt, SEASONS, unlocked, YEAR, type CatId, type Product } from './catalog';
import { GROCERY_FURN, FIX_DOOR, FIX_WINDOW, FLOORS, FURN, LIGHTS, PAINTS, SHOP_FURN, SIGNS, slotSpecs, STAFF, TABLET_UP, type FurnKind, type StaffKind } from './data';
import { ic } from './icons';
import type { ShopSave } from './save';
import { BUILDING_LVL, BUILDING_PRICE, nextStage, ownedStage, pendingWall, rentOf, salesArea, stagePrice } from './grow';
import type { RenovAct } from './shop';
import { SECURITY } from './money';
import { GENERATOR, NOBREAK } from './power';
import { thumbUrl } from './thumb';
import { hasThumb, type Vitrine } from './vitrine';

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export interface TabletHost {
  readonly s: ShopSave;
  price(p: Product): number;
  order(cart: Record<string, number>): boolean;
  buyFurniture(k: FurnKind): void;
  /** banco: quanto empresta agora (0 = não precisa) */
  loanOffer(): number;
  borrow(): boolean;
  /** paredes: quanto falta limpar e pintar (0..1) */
  workLeft(): [number, number];
  takeTool(id: number): void;
  renov(action: RenovAct, v?: string | number): boolean;
  hire(k: StaffKind): boolean;
  fire(i: number): void;
  buyLicense(c: CatId): boolean;
  upgradeTablet(): boolean;
  upgradeSec(): boolean;
  reviewsPage(): string;
  buyPower(k: 'nb' | 'gen'): boolean;
  setPrice(id: string, mult: number): void;
  setAuto(on: boolean): void;
  stockOf(id: string): number;
  furnCount(k: FurnKind): number;
  /** guardados no depósito (colocar de novo é de graça) */
  keptCount(k: FurnKind): number;
  vitrine(): Vitrine;
  furnThumb(k: FurnKind): string;
  close(): void;
}

type Tab = 'shop' | 'furn' | 'renov' | 'staff' | 'prices' | 'stats' | 'rev' | 'lic' | 'album' | 'up';
const TABS: { id: Tab; icon: string; name: () => string }[] = [
  { id: 'shop', icon: 'cart', name: () => t('pink.t.shop', 'Pedidos') },
  { id: 'furn', icon: 'sofa', name: () => t('pink.t.furn', 'Móveis') },
  { id: 'renov', icon: 'paint', name: () => t('pink.t.renov', 'Reforma') },
  { id: 'staff', icon: 'people', name: () => t('pink.t.staff', 'Equipe') },
  { id: 'prices', icon: 'tag', name: () => t('pink.t.prices', 'Preços') },
  { id: 'stats', icon: 'chart', name: () => t('pink.t.stats', 'Relatórios') },
  { id: 'rev', icon: 'review', name: () => t('pink.t.rev', 'Avaliações') },
  { id: 'lic', icon: 'lock', name: () => t('pink.t.lic', 'Licenças') },
  { id: 'album', icon: 'album', name: () => t('pink.t.album', 'Coleção') },
  { id: 'up', icon: 'up', name: () => t('pink.t.up', 'Upgrades') },
];

/** estado global do "servidor" (BO dura mesmo fechando o tablet) */
let downUntil = 0;

export class Tablet {
  readonly el: HTMLDivElement;
  private tab: Tab = 'shop';
  private cat: CatId | 'all' = 'all';
  private cart: Record<string, number> = {};
  private main!: HTMLDivElement;
  private loadT = 0;
  private boT = 0;
  constructor(
    parent: HTMLElement,
    private h: TabletHost,
    first: Tab = 'shop',
  ) {
    const o = document.createElement('div');
    o.className = 'pk-ov';
    o.innerHTML = `<div class="pk-tab"><button class="pk-tclose" aria-label="${esc(t('pink.close', 'Fechar'))}">${ic('close', 26)}</button>
      <div class="pk-scr">
        <div class="pk-url"><button data-a="back" aria-label="${esc(t('pink.t.reload', 'Recarregar'))}">${ic('rotate', 20)}</button><div class="bar"><span class="lock">${ic('lock', 16)}</span><span>${esc(brandSite())}</span><span class="pth"></span></div></div>
        <div class="pk-site"><div class="pk-nav"></div><div class="pk-main"></div></div>
      </div></div>`;
    parent.appendChild(o);
    this.el = o;
    o.addEventListener('pointerdown', (e) => e.stopPropagation());
    o.querySelector('.pk-tclose')!.addEventListener('click', () => h.close());
    o.addEventListener('click', (e) => {
      if (e.target === o) h.close();
    });
    o.querySelector('[data-a=back]')!.addEventListener('click', () => this.go(this.tab, true));
    this.main = o.querySelector('.pk-main') as HTMLDivElement;
    this.nav();
    this.go(first, true);
  }
  private nav(): void {
    const n = this.el.querySelector('.pk-nav') as HTMLDivElement;
    const cartN = Object.values(this.cart).reduce((a, b) => a + b, 0);
    n.innerHTML = TABS.map((tb) => `<button data-t="${tb.id}" class="${tb.id === this.tab ? 'on' : ''}">${ic(tb.icon, 28)}<span>${esc(tb.name())}</span>${tb.id === 'shop' && cartN ? `<i>${cartN}</i>` : ''}</button>`).join('');
    n.querySelectorAll<HTMLElement>('[data-t]').forEach((b) =>
      b.addEventListener('click', () => {
        sfx.play('tap');
        this.go(b.dataset.t as Tab, true);
      }),
    );
  }
  /** troca de aba com "carregando" (e às vezes BO) */
  go(tab: Tab, load: boolean): void {
    this.tab = tab;
    this.nav();
    (this.el.querySelector('.pth') as HTMLElement).textContent = '/' + tab;
    clearTimeout(this.loadT);
    clearTimeout(this.boT);
    const up = TABLET_UP[this.h.s.tab] ?? TABLET_UP[0];
    if (Date.now() < downUntil) return this.down();
    if (load) {
      const r = Math.random();
      if (r < up.bo * 0.25 && this.h.s.day > 1) {
        downUntil = Date.now() + 20000 + Math.random() * 20000;
        return this.down();
      }
      const slow = r < up.bo;
      const dur = up.load * (slow ? 3 : 1) * 1000;
      if (dur > 120) {
        this.render();
        const ld = document.createElement('div');
        ld.className = 'pk-load';
        ld.innerHTML = `<div class="spin"></div><div>${esc(slow ? t('pink.t.slow', 'Carregando... a internet tá lenta!') : t('pink.t.loading', 'Carregando...'))}</div><div class="bar"><b></b></div>`;
        this.main.parentElement!.appendChild(ld);
        const b = ld.querySelector('b') as HTMLElement;
        const t0 = performance.now();
        const tick = () => {
          const k = (performance.now() - t0) / dur;
          b.style.width = Math.min(100, (slow ? Math.pow(k, 2.2) : k) * 100) + '%';
          if (k >= 1 || !ld.isConnected) ld.remove();
          else this.loadT = window.setTimeout(tick, 60);
        };
        tick();
        return;
      }
    }
    this.render();
  }
  private down(): void {
    this.full = false;
    this.el.classList.remove('vfull');
    this.main.parentElement!.querySelector('.pk-bo')?.remove();
    const d = document.createElement('div');
    d.className = 'pk-bo';
    d.innerHTML = `${ic('bug', 64)}<div class="big">${esc(t('pink.t.bo', 'DEU BO!'))}</div><div>${esc(t('pink.t.down', 'O servidor da franquia caiu. Tente de novo daqui a pouquinho!'))}</div><div>${ic('wifiOff', 40)}</div><button class="pk-b">${ic('rotate', 22)}${esc(t('pink.t.retry', 'Tentar de novo'))}</button>`;
    this.main.parentElement!.appendChild(d);
    sfx.play('wrong');
    d.querySelector('button')!.addEventListener('click', () => {
      sfx.play('tap');
      if (Date.now() >= downUntil) {
        d.remove();
        this.go(this.tab, false);
      } else d.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-8px)' }, { transform: 'translateX(8px)' }, { transform: 'translateX(0)' }], { duration: 250 });
    });
    const poll = () => {
      if (!d.isConnected) return;
      if (Date.now() >= downUntil) {
        d.remove();
        this.go(this.tab, false);
      } else this.boT = window.setTimeout(poll, 1000);
    };
    this.boT = window.setTimeout(poll, 1000);
  }
  refresh(): void {
    const st = this.main.scrollTop;
    this.render();
    this.main.scrollTop = st;
  }
  private hero(title: string): string {
    return `<div class="pk-hero"><span class="logo"></span><b style="font-size:16px">${esc(title)}</b><span class="bal">${ic('coin', 20)}${esc(money(this.h.s.money))}</span></div>${this.loanCard()}`;
  }
  /** gastou tudo e falta o básico: o banco resolve com um toque */
  private loanCard(): string {
    const n = this.h.loanOffer();
    const owe = this.h.s.loan ?? 0;
    if (n) return `<div class="pk-line pk-loan">${ic('bank', 38)}<span class="grow"><b>${esc(t('pink.loan.t', 'Acabou o dinheiro?'))}</b><br><small>${esc(t('pink.loan.h', 'O banco empresta e desconta um pouco das vendas de cada dia.'))}</small></span><button class="pk-b g" data-a="loan">${ic('coin', 20)}+${esc(money(n))}</button></div>`;
    if (owe > 0 && this.tab === 'stats') return `<div class="pk-line">${ic('bank', 30)}<span class="grow">${esc(t('pink.loan.owe', 'Falta pagar ao banco'))}</span><b>${esc(money(owe))}</b></div>`;
    return '';
  }
  private mountLogo(): void {
    const l = this.main.querySelector('.logo');
    if (l) {
      const c = brandCanvas(240, 60);
      c.style.height = '30px';
      l.replaceWith(c);
    }
  }
  private render(): void {
    const s = this.h.s;
    const lv = s.lvl;
    let html = '';
    switch (this.tab) {
      case 'shop': {
        html += this.hero(t('pink.t.shopT', 'Pedir estoque'));
        html += `<div class="pk-filters"><button data-c="all" class="${this.cat === 'all' ? 'on' : ''}">${ic('star', 16)}${esc(t('pink.t.all', 'Tudo'))}</button>${CATS.map((c) => `<button data-c="${c.id}" class="${this.cat === c.id ? 'on' : ''}">${ic(c.icon, 16)}${esc(c.name)}</button>`).join('')}</div>`;
        const list = PRODUCTS.filter((p) => this.cat === 'all' || p.cat === this.cat).sort((a, b) => +unlocked(b, lv, s.lic) - +unlocked(a, lv, s.lic) || a.lvl - b.lvl);
        html += '<div class="pk-grid">';
        for (const p of list.slice(0, this.cat === 'all' ? 60 : 99)) {
          const ok = unlocked(p, lv, s.lic);
          const n = this.cart[p.id] ?? 0;
          const hot = demand(p, s.day) > 1.1;
          const stock = this.h.stockOf(p.id);
          html += `<div class="pk-it${ok ? '' : ' lock'}" data-lv="${ok ? '' : esc(CAT[p.cat].price && !s.lic.includes(p.cat) && lv >= CAT[p.cat].lvl ? '🔒' : '★' + p.lvl)}">
            ${hot ? `<span class="tg hot">${esc(t('pink.t.hot', 'Em alta'))}</span>` : stock ? `<span class="tg">${ic('box', 12)}${stock}</span>` : ''}
            <img src="${thumbUrl(p)}" width="72" height="60" alt=""><div class="nm">${esc(p.name)}</div>
            <div class="pr">${ic('box', 14)}${p.box}× · ${esc(money(p.cost * p.box))}</div>
            ${ok ? `<div class="qty"><button data-m="${p.id}" aria-label="-">−</button><span>${n}</span><button data-p="${p.id}" aria-label="+">+</button></div>` : ''}</div>`;
        }
        html += '</div>';
        const tot = Object.entries(this.cart).reduce((a, [id, n]) => a + PROD[id].cost * PROD[id].box * n, 0);
        const boxes = Object.values(this.cart).reduce((a, b) => a + b, 0);
        html += `<div class="pk-cartbar">${ic('cart', 26)}<span>${boxes} ${ic('box', 16)} · ${esc(money(tot))}</span><button class="pk-b g" data-a="order" ${boxes && tot <= s.money ? '' : 'disabled'}>${ic('truck', 24)}${esc(t('pink.t.order', 'Pedir'))}</button></div>`;
        break;
      }
      case 'furn': {
        const list = this.furnList();
        if (!this.pick || !list.includes(this.pick)) this.pick = list.find((k) => this.h.keptCount(k)) ?? list[0];
        html += `<div class="pk-loja"><div class="lst">${this.loanCard()}<div class="g2">`;
        for (const k of list) {
          const f = FURN[k];
          const ok = lv >= f.lvl;
          const kept = this.h.keptCount(k);
          const has = this.h.furnCount(k);
          const u = hasThumb(k, s.kind === 'grocery');
          html += `<button class="fi${ok ? '' : ' lock'}${k === this.pick ? ' on' : ''}" data-f="${k}"><span class="im">${u ? `<img src="${u}" alt="">` : `<img data-th="${k}" alt="">`}</span><span class="tx"><b>${esc(f.name)}</b><span class="pr">${kept ? `${ic('box', 14)}${esc(t('pink.t.kept', 'Guardado'))} ${kept}` : `${ic('coin', 14)}${esc(money(f.price))}`}</span></span>${ok ? (has ? `<i class="tg">${has}</i>` : '') : `<i class="tg lk">★${f.lvl}</i>`}</button>`;
        }
        html += `</div></div><aside class="vit"></aside></div>`;
        break;
      }
      case 'renov': {
        const r = s.renov;
        html += this.hero(t('pink.t.renovT', 'Reforma da loja'));
        const fix = (id: string, icon: string, name: string, price: number, done: boolean) =>
          `<div class="pk-line">${ic(icon, 30)}<span class="grow">${esc(name)}</span>${done ? ic('check', 26) : `<button class="pk-b g" data-r="${id}" ${s.money >= price ? '' : 'disabled'}>${ic('coin', 18)}${esc(money(price))}</button>`}</div>`;
        html += `<div class="pk-sec">${ic('wall', 22)}${esc(t('pink.t.fix', 'Consertos'))}</div>`;
        const wk = this.h.workLeft();
        const bar = (icon: string, name: string, left: number, tool: number) =>
          `<div class="pk-line">${ic(icon, 30)}<span class="grow">${esc(name)}<i class="pk-work"><i style="width:${Math.round((1 - left) * 100)}%"></i></i></span>${left < 0.02 ? ic('check', 26) : `<button class="pk-b g" data-tool="${tool}">${ic(icon, 20)}</button>`}</div>`;
        html += bar('mop', t('pink.r.clean', 'Limpar as paredes'), wk[0], 1) + bar('paint', t('pink.r.paint', 'Pintar as paredes'), wk[1], 3);
        html += fix('window', 'window', t('pink.r.window', 'Vitrines novas'), FIX_WINDOW, r.window);
        html += fix('door', 'door', t('pink.r.door', 'Porta de vidro automática'), FIX_DOOR, r.door);
        html += `<div class="pk-sec">${ic('paint', 22)}${esc(t('pink.t.paint', 'Cor das paredes'))}</div>
          <div class="pk-sw">${PAINTS.map((p) => `<button data-paint="${p.id}" class="${r.paint === p.id ? 'on' : ''}" style="background:${p.c}" aria-label="${esc(p.name)}"></button>`).join('')}</div>
          <div style="font-size:12px;font-weight:700;color:var(--k7a5a6a)">${ic('coin', 14)} ${esc(r.walls ? money(80) : t('pink.t.free', 'grátis'))}</div>`;
        html += `<div class="pk-sec">${ic('floor', 22)}${esc(t('pink.t.floor', 'Piso'))}</div>`;
        for (const f of FLOORS.filter((x) => x.id !== 'broken')) html += this.opt('floor', f.id, 'floor', f.name, f.price, f.lvl, r.floor === f.id, f.beauty);
        html += `<div class="pk-sec">${ic('sign', 22)}${esc(t('pink.t.sign', 'Placa da fachada'))}</div>`;
        for (const f of SIGNS.filter((x) => x.id !== 'none')) html += this.opt('sign', f.id, 'sign', f.name, f.price, f.lvl, r.sign === f.id, f.beauty);
        html += `<div class="pk-sec">${ic('bulb', 22)}${esc(t('pink.t.light', 'Iluminação'))}</div>`;
        LIGHTS.forEach((l, i) => {
          if (i > 0) html += this.opt('light', String(i), 'bulb', l.name, l.price, l.lvl, r.light === i, l.beauty, r.light > i);
        });
        html += `<div class="pk-sec">${ic('expand', 22)}${esc(t('pink.t.exp', 'Ampliar a loja'))}</div>`;
        html += `<div class="pk-line">${ic('house', 30)}<span class="grow"><b>${esc(ownedStage(r).name)}</b> · ${Math.round(salesArea(r))} m²<br><small>${esc(t('pink.t.rent', 'Aluguel'))}: ${r.own ? esc(t('pink.t.noRent', 'nenhum (prédio seu!)')) : `${esc(money(rentOf(r, lv)))}/${esc(t('pink.t.dayShort', 'dia'))}`}</small></span></div>`;
        const pw = pendingWall(r);
        const ns = nextStage(r);
        if (pw) html += `<div class="pk-line" style="background:#fff3c4">${ic('hammer', 30)}<span class="grow"><b>${esc(pw.name)}</b><br><small>${esc(t('pink.t.smash', 'Quebre a parede com a marreta!'))} (${r.hits}/${pw.hits})</small></span></div>`;
        else if (ns) {
          const pr = stagePrice(r, ns);
          const lock = lv < ns.lvl;
          html += `<div class="pk-line" style="${lock ? 'opacity:.55' : ''}">${ic(ns.icon, 30)}<span class="grow"><b>${esc(ns.name)}</b> · +${Math.round((ns.x1 - ns.x0) * -ns.zB - salesArea(r))} m²<br><small>${esc(t('pink.t.rent', 'Aluguel'))}: ${r.own ? '—' : `${esc(money(ns.rent + lv * 3))}/${esc(t('pink.t.dayShort', 'dia'))}`}</small></span>${lock ? `<b>★${ns.lvl}</b>` : `<button class="pk-b g" data-grow="1" ${s.money >= pr ? '' : 'disabled'}>${ic('coin', 18)}${esc(pr ? money(pr) : t('pink.t.free', 'grátis'))}</button>`}</div>`;
        } else html += `<div class="pk-line">${ic('check', 28)}<span class="grow">${esc(t('pink.t.maxSize', 'A loja está no tamanho máximo!'))}</span></div>`;
        // meta de longo prazo: comprar o prédio
        html += `<div class="pk-line" style="${r.own ? 'background:#fff3c4' : lv < BUILDING_LVL ? 'opacity:.55' : ''}">${ic('key', 30)}<span class="grow"><b>${esc(t('pink.t.buyBuilding', 'Comprar o prédio'))}</b><br><small>${esc(t('pink.t.buyBuildingHelp', 'Acaba o aluguel e as salas do lado ficam de graça'))}</small></span>${r.own ? ic('check', 26) : lv < BUILDING_LVL ? `<b>★${BUILDING_LVL}</b>` : `<button class="pk-b g" data-own="1" ${s.money >= BUILDING_PRICE ? '' : 'disabled'}>${ic('coin', 18)}${esc(money(BUILDING_PRICE))}</button>`}</div>`;
        break;
      }
      case 'staff': {
        html += this.hero(t('pink.t.staffT', 'Equipe'));
        html += `<div class="pk-sec">${ic('people', 22)}${esc(t('pink.t.team', 'Minha equipe'))} (${s.staff.length})</div>`;
        if (!s.staff.length) html += `<div class="pk-line"><span class="grow">${esc(t('pink.t.noStaff', 'Ninguém ainda — você faz tudo sozinho!'))}</span></div>`;
        s.staff.forEach((m, i) => {
          const d = STAFF[m.k];
          html += `<div class="pk-line">${ic(d.icon, 28)}<span class="grow"><b>${esc(m.name)}</b> · ${esc(d.name)}</span><span>${ic('coin', 14)}${esc(money(d.wage))}/${esc(t('pink.t.dayShort', 'dia'))}</span><button class="pk-b w" data-fire="${i}">${ic('close', 18)}</button></div>`;
        });
        html += `<div class="pk-sec">${ic('up', 22)}${esc(t('pink.t.hire', 'Contratar'))}</div><div class="pk-grid">`;
        for (const k of Object.keys(STAFF) as StaffKind[]) {
          const d = STAFF[k];
          const ok = lv >= d.lvl;
          html += `<div class="pk-it${ok ? '' : ' lock'}" data-lv="★${d.lvl}" data-hire="${k}">${ic(d.icon, 48)}<div class="nm">${esc(d.name)}</div>${d.help ? `<div style="font-size:10px;line-height:1.15;color:var(--k7a5a6a)">${esc(d.help)}</div>` : ''}<div class="pr">${ic('coin', 14)}${esc(money(d.hire))}</div><div style="font-size:11px">${esc(money(d.wage))}/${esc(t('pink.t.dayShort', 'dia'))}</div></div>`;
        }
        html += '</div>';
        break;
      }
      case 'prices': {
        html += this.hero(t('pink.t.pricesT', 'Preços'));
        html += `<div style="font-size:12px;font-weight:700;color:var(--k7a5a6a);text-align:left">${ic('tag', 16)} ${esc(t('pink.t.priceHelp', 'Preço justo = mercado. Mais caro dá mais lucro, mas o cliente pode achar caro!'))}</div>`;
        const list = PRODUCTS.filter((p) => unlocked(p, lv, s.lic) && (this.h.stockOf(p.id) > 0 || s.sold[p.id]));
        if (!list.length) html += `<div class="pk-line"><span class="grow">${esc(t('pink.t.noProducts', 'Peça produtos primeiro!'))}</span></div>`;
        for (const p of list) {
          const m = s.prices[p.id] ?? 1;
          const pr = this.h.price(p);
          const col = m > 1.3 ? '#e8336f' : m > 1.12 ? '#ff8a3a' : m < 0.9 ? '#3a8ad8' : '#2fa35a';
          html += `<div class="pk-line"><img src="${thumbUrl(p)}" width="36" height="30" alt=""><span class="grow">${esc(p.name)}<br><small style="color:var(--k7a5a6a)">${esc(t('pink.t.market', 'Mercado'))} ${esc(money(p.mkt))}</small></span><input type="range" min="0.7" max="1.6" step="0.05" value="${m}" data-pr="${p.id}"><b style="min-width:70px;color:${col}" data-pv="${p.id}">${esc(money(pr))}</b></div>`;
        }
        break;
      }
      case 'stats': {
        html += this.hero(t('pink.t.statsT', 'Relatórios'));
        const last = s.hist.slice(-10);
        const rev = s.hist.reduce((a, b) => a + b.rev, 0);
        html += `<div class="pk-stats">
          <div class="pk-stat">${ic('coin', 30)}<span>${esc(t('pink.t.revenue', 'Faturamento'))}<b>${esc(money(rev))}</b></span></div>
          <div class="pk-stat">${ic('people', 30)}<span>${esc(t('pink.t.customers', 'Clientes'))}<b>${fmt(s.totalCust)}</b></span></div>
          <div class="pk-stat">${ic('heart', 30)}<span>${esc(t('pink.t.rep', 'Reputação'))}<b>${Math.round(s.rep)}%</b></span></div>
          <div class="pk-stat">${ic('combo', 30)}<span>${esc(t('pink.t.bestCombo', 'Melhor combo'))}<b>×${s.bestCombo}</b></span></div></div>`;
        html += `<div class="pk-sec">${ic('chart', 22)}${esc(t('pink.t.days', 'Últimos dias'))}</div><canvas class="pk-chart" width="600" height="150"></canvas>`;
        const best = Object.entries(s.sold).sort((a, b) => b[1] - a[1]).slice(0, 5);
        html += `<div class="pk-sec">${ic('star', 22)}${esc(t('pink.t.best', 'Mais vendidos'))}</div>`;
        if (!best.length) html += `<div class="pk-line"><span class="grow">—</span></div>`;
        best.forEach(([id, n], i) => {
          const p = PROD[id];
          if (p) html += `<div class="pk-line"><b>${i + 1}º</b><img src="${thumbUrl(p)}" width="36" height="30" alt=""><span class="grow">${esc(p.name)}</span><b>${n}</b></div>`;
        });
        // tendência: estação atual e próxima
        const cur = seasonAt(s.day);
        const d = ((s.day % YEAR) + YEAR) % YEAR;
        const next = [...SEASONS].sort((a, b) => ((a.from - d + YEAR) % YEAR) - ((b.from - d + YEAR) % YEAR)).find((x) => x !== cur);
        html += `<div class="pk-sec">${ic('sun', 22)}${esc(t('pink.t.trend', 'Tendências'))}</div>`;
        if (cur) html += `<div class="pk-line" style="background:${cur.color}22">${ic('sparkle', 24)}<span class="grow"><b>${esc(cur.name)}</b> — ${esc(t('pink.t.now', 'agora!'))} ${Object.keys(cur.boost).map((c) => ic(CAT[c as CatId].icon, 20)).join('')}${cur.all ? '×2' : ''}</span></div>`;
        if (next) html += `<div class="pk-line">${ic('clock', 24)}<span class="grow"><b>${esc(next.name)}</b> — ${esc(t('pink.t.inDays', 'em {n} dias', { n: (next.from - d + YEAR) % YEAR }))} ${Object.keys(next.boost).map((c) => ic(CAT[c as CatId].icon, 20)).join('')}</span></div>`;
        const trending = PRODUCTS.filter((p) => unlocked(p, lv, s.lic))
          .sort((a, b) => demand(b, s.day) - demand(a, s.day))
          .slice(0, 4);
        html += `<div class="pk-grid">${trending.map((p) => `<div class="pk-it"><span class="tg hot">${esc(t('pink.t.hot', 'Em alta'))}</span><img src="${thumbUrl(p)}" width="72" height="60" alt=""><div class="nm">${esc(p.name)}</div></div>`).join('')}</div>`;
        this.main.innerHTML = html;
        this.mountLogo();
        this.chart(last);
        this.bind();
        return;
      }
      case 'rev':
        html += this.h.reviewsPage();
        break;
      case 'lic': {
        html += this.hero(t('pink.t.licT', 'Licenças de produtos'));
        html += '<div class="pk-grid">';
        for (const c of CATS) {
          const owned = c.price === 0 || s.lic.includes(c.id);
          const ok = lv >= c.lvl;
          html += `<div class="pk-it${ok ? '' : ' lock'}${owned ? ' owned' : ''}" data-lv="★${c.lvl}" ${!owned && ok ? `data-lic="${c.id}"` : ''}>${ic(c.icon, 50)}<div class="nm">${esc(c.name)}</div><div class="pr">${owned ? ic('check', 18) : `${ic('coin', 14)}${esc(money(c.price))}`}</div><div style="font-size:11px">${PRODUCTS.filter((p) => p.cat === c.id).length} ${ic('box', 12)}</div></div>`;
        }
        html += '</div>';
        break;
      }
      case 'album': {
        const have = PRODUCTS.filter((p) => s.sold[p.id]).length;
        html += this.hero(t('pink.t.albumT', 'Coleção: {n} de {m}', { n: have, m: PRODUCTS.length }));
        html += '<div class="pk-grid" style="grid-template-columns:repeat(auto-fill,minmax(78px,1fr))">';
        for (const p of PRODUCTS) {
          const got = !!s.sold[p.id];
          html += `<div class="pk-it" style="${got ? '' : 'filter:brightness(0) opacity(.18)'}"><img src="${thumbUrl(p)}" width="60" height="50" alt=""><div style="font-size:10px;line-height:1.1">${got ? esc(p.name) : '?'}</div></div>`;
        }
        html += '</div>';
        break;
      }
      case 'up': {
        html += this.hero(t('pink.t.upT', 'Upgrades'));
        const cur = TABLET_UP[s.tab];
        const nx = TABLET_UP[s.tab + 1];
        html += `<div class="pk-line">${ic('tablet', 34)}<span class="grow"><b>${esc(cur.name)}</b><br><small>${ic('speed', 14)} ${cur.load}s · ${ic('bug', 14)} ${Math.round(cur.bo * 100)}%</small></span>${nx ? `<button class="pk-b g" data-a="tab" ${s.money >= nx.price ? '' : 'disabled'}>${ic('up', 20)}${esc(nx.name)} · ${esc(money(nx.price))}</button>` : ic('check', 26)}</div>`;
        html += `<div class="pk-line">${ic('truck', 34)}<span class="grow"><b>${esc(t('pink.t.auto', 'Pedido automático'))}</b><br><small>${esc(t('pink.t.autoHelp', 'Repõe sozinho o que acabou, no fim do dia'))}</small></span>${lv >= 22 ? `<button class="pk-b ${s.auto ? 'g' : 'w'}" data-a="auto">${s.auto ? ic('check', 20) : ic('close', 20)}</button>` : `<b>★22</b>`}</div>`;
        {
          // segurança: câmeras → alarme automático → carro-forte → risco ~0
          const nx2 = SECURITY[s.sec + 1];
          const what = s.sec >= 8 ? t('pink.t.secArmored', 'carro-forte todo dia') : s.sec >= 5 ? t('pink.t.secAlarm', 'alarme automático') : s.sec >= 1 ? t('pink.t.secCams', 'câmeras') : t('pink.t.secNone', 'nenhuma');
          html += `<div class="pk-line">${ic('cctv', 34)}<span class="grow"><b>${esc(t('pink.t.sec', 'Segurança'))} ${s.sec}/10</b><br><small>${esc(what)} · ${esc(t('pink.t.secHelp', 'menos furtos e assaltos'))}</small></span>${nx2 ? (s.lvl < nx2.lvl ? `<b>★${nx2.lvl}</b>` : `<button class="pk-b g" data-a="sec" ${s.money >= nx2.price ? '' : 'disabled'}>${ic('up', 20)}${esc(money(nx2.price))}</button>`) : ic('check', 26)}</div>`;
        }
        if (s.kind === 'grocery') {
          // energia: no-break e gerador
          const pw = s.pw ?? { nb: false, gen: false };
          for (const [k, d, icon, name, help] of [
            ['nb', NOBREAK, 'bolt', t('pink.t.nobreak', 'No-break'), t('pink.t.nobreakH', 'Segura as geladeiras uns 45 minutos sem luz')],
            ['gen', GENERATOR, 'generator', t('pink.t.generator', 'Gerador'), t('pink.t.generatorH', 'Liga sozinho quando a luz cai: nada estraga')],
          ] as const)
            html += `<div class="pk-line">${ic(icon, 34)}<span class="grow"><b>${esc(name)}</b><br><small>${esc(help)}</small></span>${pw[k] ? ic('check', 26) : lv < d.lvl ? `<b>★${d.lvl}</b>` : `<button class="pk-b g" data-pw="${k}" ${s.money >= d.price ? '' : 'disabled'}>${ic('coin', 18)}${esc(money(d.price))}</button>`}</div>`;
        }
        if (s.coupons > 0) html += `<div class="pk-line">${ic('gift', 34)}<span class="grow"><b>${esc(t('pink.t.coupons', 'Cupons de desconto'))}</b></span><b>${esc(money(s.coupons))}</b></div>`;
        break;
      }
    }
    this.main.innerHTML = html;
    this.mountLogo();
    this.bind();
  }
  private opt(kind: 'floor' | 'sign' | 'light' | 'exp', v: string, icon: string, name: string, price: number, lvl: number, on: boolean, beauty: number, passed = false, blocked = false): string {
    const s = this.h.s;
    const lock = s.lvl < lvl;
    return `<div class="pk-line" style="${lock ? 'opacity:.55' : ''}">${ic(icon, 28)}<span class="grow">${esc(name)}${beauty ? ` <small style="color:var(--kb03a74)">${ic('sparkle', 12)}+${beauty}</small>` : ''}</span>${
      on || passed ? ic('check', 26) : lock ? `<b>★${lvl}</b>` : blocked ? ic('lock', 24) : `<button class="pk-b g" data-${kind}="${v}" ${s.money >= price ? '' : 'disabled'}>${ic('coin', 18)}${esc(money(price))}</button>`
    }</div>`;
  }
  private chart(days: ShopSave['hist']): void {
    const c = this.main.querySelector('canvas.pk-chart') as HTMLCanvasElement | null;
    if (!c) return;
    const x = c.getContext('2d')!;
    const W = c.width;
    const H = c.height;
    x.clearRect(0, 0, W, H);
    if (!days.length) {
      x.fillStyle = '#c9a0b4';
      x.font = 'bold 18px sans-serif';
      x.textAlign = 'center';
      x.fillText('—', W / 2, H / 2);
      return;
    }
    const max = Math.max(10, ...days.map((d) => d.rev));
    const bw = (W - 40) / days.length;
    days.forEach((d, i) => {
      const h1 = (d.rev / max) * (H - 30);
      const h2 = (Math.max(0, d.prof) / max) * (H - 30);
      x.fillStyle = '#ffc6de';
      x.beginPath();
      x.roundRect(20 + i * bw + 4, H - 18 - h1, bw - 8, h1, 6);
      x.fill();
      x.fillStyle = '#ff5fa2';
      x.beginPath();
      x.roundRect(20 + i * bw + 10, H - 18 - h2, bw - 20, h2, 4);
      x.fill();
      x.fillStyle = '#7a5a6a';
      x.font = 'bold 12px sans-serif';
      x.textAlign = 'center';
      x.fillText(String(d.d), 20 + i * bw + bw / 2, H - 4);
    });
  }
  private pick: FurnKind | null = null;
  private vit: Vitrine | null = null;
  private full = false;
  private furnList(): FurnKind[] {
    return this.h.s.kind === 'grocery' ? GROCERY_FURN : SHOP_FURN;
  }
  /** botão voltar do Android: sai da tela cheia antes de fechar o tablet */
  back(): boolean {
    if (!this.full) return false;
    this.setFull(false);
    return true;
  }
  private setFull(on: boolean): void {
    this.full = on;
    this.vit?.front();
    this.el.querySelector('.pk-loja')?.classList.toggle('full', on);
    this.el.classList.toggle('vfull', on);
    this.panel();
  }
  /** painel fixo: o móvel escolhido em 3D, o que ele faz e o botão de comprar */
  private panel(): void {
    const a = this.main.querySelector<HTMLElement>('.vit');
    const k = this.pick;
    if (!a || !k) return;
    const s = this.h.s;
    const f = FURN[k];
    const kept = this.h.keptCount(k);
    const lock = s.lvl < f.lvl;
    const poor = !kept && s.money < f.price;
    const n = slotSpecs(k).length;
    this.vit ??= this.h.vitrine();
    this.vit.show(k);
    const label = lock ? `★ ${f.lvl}` : kept ? `${ic('box', 22)}${esc(t('pink.place', 'Colocar'))}` : `${ic('coin', 22)}${esc(t('pink.t.buy', 'Comprar'))} ${esc(money(f.price).replace(/,00$/, ''))}`;
    a.innerHTML = `<div class="v3">${this.full ? `<button class="pk-b w bk" data-v="full">${ic('back', 20)}${esc(t('pink.t.back', 'Voltar'))}</button>` : `<button class="ex" data-v="full" aria-label="${esc(t('pink.t.fullscreen', 'Ver em tela cheia'))}">${ic('full', 24)}</button>`}
      <span class="zm"><button data-v="in" aria-label="${esc(t('pink.t.zoomIn', 'Aproximar'))}">+</button><button data-v="out" aria-label="${esc(t('pink.t.zoomOut', 'Afastar'))}">−</button></span></div>
      <div class="inf"><b>${esc(f.name)}</b><span>${f.beauty ? `<i>${ic('sparkle', 15)}+${f.beauty}</i>` : ''}${n ? `<i>${ic('shelf', 15)}${esc(t('pink.t.slots', '{n} vagas', { n }))}</i>` : ''}<i>${ic('ruler', 15)}${f.w.toFixed(1).replace('.', ',')} × ${f.d.toFixed(1).replace('.', ',')} m</i></span></div>
      <button class="pk-b g buy" data-v="buy" ${lock || poor ? 'disabled' : ''}>${label}</button>`;
    a.querySelector('.v3')!.prepend(this.vit.canvas);
    a.querySelectorAll<HTMLElement>('[data-v]').forEach((b) =>
      b.addEventListener('click', () => {
        const v = b.dataset.v;
        sfx.play('tap');
        if (v === 'full') this.setFull(!this.full);
        else if (v === 'in') this.vit?.zoomBy(1.25);
        else if (v === 'out') this.vit?.zoomBy(0.8);
        else if (v === 'buy') this.h.buyFurniture(k);
      }),
    );
  }
  /** fotos dos móveis: uma por vez, para não travar a abertura */
  private thT = 0;
  private thumbs(): void {
    clearTimeout(this.thT);
    const im = this.main.querySelector<HTMLImageElement>('img[data-th]');
    if (!im) return;
    im.src = this.h.furnThumb(im.dataset.th as FurnKind);
    im.removeAttribute('data-th');
    this.thT = window.setTimeout(() => this.thumbs(), 16);
  }
  private bind(): void {
    const m = this.main;
    const h = this.h;
    const on = <T extends HTMLElement>(sel: string, f: (e: T) => void) => m.querySelectorAll<T>(sel).forEach((e) => e.addEventListener('click', () => f(e)));
    on('[data-c]', (e) => {
      sfx.play('tap');
      this.cat = e.dataset.c as CatId | 'all';
      this.render();
    });
    on('[data-p]', (e) => {
      const id = e.dataset.p!;
      this.cart[id] = Math.min(20, (this.cart[id] ?? 0) + 1);
      sfx.play('tap');
      this.refresh();
      this.nav();
    });
    on('[data-m]', (e) => {
      const id = e.dataset.m!;
      this.cart[id] = Math.max(0, (this.cart[id] ?? 0) - 1);
      if (!this.cart[id]) delete this.cart[id];
      sfx.play('tap');
      this.refresh();
      this.nav();
    });
    on('[data-tool]', (e) => h.takeTool(+e.dataset.tool!));
    on('[data-a=loan]', () => h.borrow() && this.refresh());
    on('[data-a=order]', () => {
      if (h.order(this.cart)) {
        this.cart = {};
        this.refresh();
        this.nav();
      }
    });
    on('[data-f]', (e) => {
      sfx.play('tap');
      this.pick = e.dataset.f as FurnKind;
      m.querySelectorAll('[data-f]').forEach((q) => q.classList.toggle('on', q === e));
      this.panel();
    });
    m.classList.toggle('loja', this.tab === 'furn');
    if (this.tab === 'furn') {
      this.panel();
      this.thumbs();
    } else {
      this.vit?.dispose();
      this.vit = null;
      if (this.full) this.setFull(false);
    }
    on('[data-r]', (e) => h.renov(e.dataset.r as 'walls') && this.refresh());
    on('[data-paint]', (e) => h.renov('paint', e.dataset.paint!) && this.refresh());
    on('[data-floor]', (e) => h.renov('floor', e.dataset.floor!) && this.refresh());
    on('[data-sign]', (e) => h.renov('sign', e.dataset.sign!) && this.refresh());
    on('[data-light]', (e) => h.renov('light', +e.dataset.light!) && this.refresh());
    on('[data-grow]', () => h.renov('grow') && this.refresh());
    on('[data-own]', () => h.renov('own') && this.refresh());
    on('[data-hire]', (e) => {
      const k = e.dataset.hire as StaffKind;
      if (h.s.lvl < STAFF[k].lvl) return void sfx.play('wrong');
      if (h.hire(k)) this.refresh();
    });
    on('[data-fire]', (e) => {
      h.fire(+e.dataset.fire!);
      this.refresh();
    });
    on('[data-lic]', (e) => h.buyLicense(e.dataset.lic as CatId) && this.refresh());
    on('[data-a=tab]', () => h.upgradeTablet() && this.refresh());
    on('[data-a=sec]', () => h.upgradeSec() && this.refresh());
    on('[data-pw]', (e) => h.buyPower(e.dataset.pw as 'nb' | 'gen') && this.refresh());
    on('[data-a=auto]', () => {
      h.setAuto(!h.s.auto);
      this.refresh();
    });
    m.querySelectorAll<HTMLInputElement>('[data-pr]').forEach((r) =>
      r.addEventListener('input', () => {
        const id = r.dataset.pr!;
        h.setPrice(id, +r.value);
        const pv = m.querySelector(`[data-pv="${id}"]`) as HTMLElement;
        if (pv) pv.textContent = money(h.price(PROD[id]));
      }),
    );
  }
  dispose(): void {
    clearTimeout(this.loadT);
    clearTimeout(this.boT);
    clearTimeout(this.thT);
    this.vit?.dispose();
    this.vit = null;
    this.el.remove();
  }
}
export type { Tab as TabletTab };
