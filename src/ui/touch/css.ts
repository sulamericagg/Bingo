/** CSS dos controles de toque (injetado uma vez). */
const CSS = `
.tc-joy{position:absolute;left:0;top:0;width:0;height:0;pointer-events:none;z-index:30;opacity:0;transition:opacity .25s}
.tc-joy.on{opacity:1;transition:opacity .06s}
.tc-joy.idle{opacity:.38}
.tc-joy .tc-ring{position:absolute;border-radius:50%;background:radial-gradient(circle,rgba(255,255,255,.10) 55%,rgba(255,255,255,.18));border:2px solid rgba(255,255,255,.42);box-shadow:0 0 0 1px rgba(0,0,0,.15)}
.tc-joy .tc-knob{position:absolute;border-radius:50%;background:rgba(255,255,255,.88);box-shadow:0 2px 6px rgba(0,0,0,.35),inset 0 0 0 2px rgba(42,11,92,.35);will-change:transform}
.tc-run{position:absolute;left:-23px;width:46px;height:46px;margin-top:-23px;box-sizing:border-box;padding:6px;border-radius:50%;background:rgba(24,16,10,.62);border:2px solid rgba(255,255,255,.4);opacity:0;transform:translateY(14px) scale(.7);transition:opacity .15s,transform .15s,background .15s}
.tc-run svg{display:block;width:100%;height:100%;overflow:visible}
.tc-run .rl-lock{opacity:.5}
.tc-joy.on.running .tc-run,.tc-joy.locked .tc-run{opacity:1;transform:none}
.tc-joy.arm .tc-run,.tc-joy.locked .tc-run{background:#2f8f2c;border-color:#d9ffc8;box-shadow:0 0 0 4px rgba(120,240,90,.35)}
.tc-joy.arm .rl-lock,.tc-joy.locked .rl-lock{opacity:1}
.tc-joy.running .tc-ring{border-color:#ffd23a;box-shadow:0 0 0 1px rgba(0,0,0,.2),0 0 14px rgba(255,205,50,.45)}
.tc-joy.locked{opacity:1!important}
.tc-btn{touch-action:none;-webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none;transition:transform .07s ease-out,filter .07s;min-width:56px;min-height:56px}
.tc-btn.tc-pressed{transform:scale(.9);filter:brightness(1.12)}
/* --- modo teclado+mouse / controle (src/ui/input): some o que é só de toque --- */
html[data-input=kbm] .tc-joy,html[data-input=pad] .tc-joy{display:none!important}
html:not([data-input=touch]) .in-hide{opacity:0!important;pointer-events:none!important}
.in-xhair{position:fixed;left:50%;top:50%;width:6px;height:6px;margin:-3px 0 0 -3px;border-radius:50%;background:#fff;box-shadow:0 0 0 1.5px rgba(0,0,0,.7),0 0 6px rgba(0,0,0,.35);z-index:2147480000;pointer-events:none}
.in-clickhint{position:fixed;left:50%;top:calc(var(--edge-t,8px) + 58px);transform:translateX(-50%);z-index:2147480000;pointer-events:none;padding:5px 12px;border-radius:99px;background:rgba(20,8,50,.78);color:#fff;font:700 12.5px/1.2 var(--font,'Fredoka',system-ui,sans-serif);white-space:nowrap}
.in-cursor{position:fixed;left:0;top:0;z-index:2147482000;pointer-events:none;display:none;margin:-3px 0 0 -6px;filter:drop-shadow(0 2px 3px rgba(0,0,0,.5));will-change:transform}
.in-cursor.on{display:block}
.in-cursor.down svg{transform:scale(.82);transform-origin:6px 3px}
.in-key,.in-pad{display:inline-grid;place-items:center;vertical-align:middle;font-style:normal;flex:none}
.in-key{min-width:22px;height:22px;box-sizing:border-box;padding:0 5px;border-radius:6px;background:#fff;color:#2a0b5c;border:2px solid #2a0b5c;box-shadow:0 2px 0 #2a0b5c;font:800 12px/1 var(--font,'Fredoka',system-ui,sans-serif)}
.in-key.wide{font-size:10.5px;padding:0 6px}
.in-key.in-mouse{background:none;border:0;box-shadow:none;padding:0;min-width:0}
.in-pad.in-face{width:22px;height:22px;border-radius:50%;background:var(--c,#3a3550);color:#fff;border:1.5px solid #fff;box-shadow:0 0 0 1.5px rgba(0,0,0,.55);font:800 12.5px/1 var(--font,'Fredoka',system-ui,sans-serif)}
.in-pad.in-pill{min-width:26px;height:20px;box-sizing:border-box;padding:0 5px;border-radius:7px;background:#3a3550;color:#fff;border:1.5px solid #fff;box-shadow:0 0 0 1.5px rgba(0,0,0,.55);font:800 10.5px/1 var(--font,'Fredoka',system-ui,sans-serif)}
.in-hotnum{display:block;font:800 11px/1 var(--font,'Fredoka',system-ui,sans-serif);color:#fff;text-shadow:0 1px 0 #000,0 0 3px #000;opacity:.9}
.in-badges{position:fixed;inset:0;z-index:2147479000;pointer-events:none}
.in-badges>i{position:absolute;left:0;top:0;display:block;will-change:transform}
.in-hints{position:fixed;left:calc(var(--edge-l,12px) + 4px);bottom:calc(var(--edge-b,12px) + 6px);z-index:2147479000;pointer-events:none;display:flex;flex-direction:column;gap:5px;opacity:0;transition:opacity .35s}
.in-hints.on{opacity:1}
.in-hints>span{display:flex;align-items:center;gap:6px;color:#fff;font:700 12.5px/1 var(--font,'Fredoka',system-ui,sans-serif);text-shadow:0 1px 2px #000,0 0 4px rgba(0,0,0,.8)}
.in-hints>span>b{display:flex;gap:3px;min-width:58px;justify-content:flex-end}
html[data-input=touch] .in-hints,html[data-input=touch] .in-badges,html[data-input=touch] .in-xhair,html[data-input=touch] .in-clickhint,html[data-input=touch] .in-cursor{display:none!important}
.in-players{position:fixed;left:50%;top:14%;transform:translateX(-50%);z-index:2147481000;pointer-events:none;min-width:220px;max-width:70vw;padding:10px 14px;border-radius:14px;background:rgba(12,6,32,.82);color:#fff;font:700 15px/1.3 var(--font,'Fredoka',system-ui,sans-serif);box-shadow:0 8px 30px rgba(0,0,0,.4)}
.in-players h4{margin:0 0 6px;font-size:12px;letter-spacing:.6px;text-transform:uppercase;opacity:.7;text-align:center}
.in-players div{display:flex;align-items:center;gap:8px;padding:3px 0}
.in-players div i{width:9px;height:9px;border-radius:50%;background:#4fd67a;flex:none}
.in-players div.off i{background:#888}
.in-players div.me b{color:#ffd34a}
/* botão de pulo no lugar padrão (alcance do polegar por idade — ./ergo.ts): só no toque */
html[data-input=touch] .tc-ergo-jump{right:calc(var(--edge-r,12px) + 6px)!important;bottom:calc(var(--edge-b,12px) + var(--tc-jump-lift,30px))!important;left:auto!important;top:auto!important;width:var(--tc-jump-size,64px)!important;height:var(--tc-jump-size,64px)!important}
html[data-input=touch] .tc-ergo-jump.tc-ergo-l{left:calc(var(--edge-l,12px) + 6px)!important;right:auto!important}
`;
let done = false;
export function ensureTouchCss(): void {
  if (done || typeof document === 'undefined') return;
  done = true;
  const s = document.createElement('style');
  s.id = 'tc-css';
  s.textContent = CSS;
  document.head.appendChild(s);
}

/* ---------- margens seguras de borda (--edge-*), em px ---------- */
export interface Edges {
  t: number;
  l: number;
  r: number;
  b: number;
}
let edgeCache: Edges | null = null;
if (typeof window !== 'undefined') {
  const inval = () => (edgeCache = null);
  window.addEventListener('resize', inval);
  window.addEventListener('orientationchange', inval);
}
/**
 * Valores atuais de --edge-t/l/r/b (src/ui/styles.css) em px — use para não pôr controles nem
 * zonas de toque embaixo da barra de navegação do Android (ver docs/CONTROLES.md).
 */
export function edges(): Edges {
  if (edgeCache) return edgeCache;
  if (typeof document === 'undefined' || !document.body) return { t: 8, l: 12, r: 12, b: 12 };
  const p = document.createElement('div');
  p.style.cssText =
    'position:fixed;visibility:hidden;pointer-events:none;left:0;top:0;width:0;height:0;padding:var(--edge-t,8px) var(--edge-r,12px) var(--edge-b,12px) var(--edge-l,12px)';
  document.body.appendChild(p);
  const cs = getComputedStyle(p);
  edgeCache = { t: parseFloat(cs.paddingTop) || 0, r: parseFloat(cs.paddingRight) || 0, b: parseFloat(cs.paddingBottom) || 0, l: parseFloat(cs.paddingLeft) || 0 };
  p.remove();
  return edgeCache;
}
