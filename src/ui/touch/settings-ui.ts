/**
 * Seção "Controles" do Ajustes + chave "Jogar sozinho" (componente único para todos os jogos).
 */
import { tap } from '../../core/haptics';
import { t } from '../../i18n';
import { joyRadius } from './joystick';
import { REMAPPABLE, actionLabel, codesOf, isDefaultBindings, keyGlyph, onBindings, rebind, resetBindings, type Action } from '../input/bindings';
import { glyphFamily, padConnected, padGlyph, padId, padRumble, PAD } from '../input/gamepad';
import { captureInput } from '../input/router';
import { getInputMode, onInputMode } from '../input/state';
import { agePicker } from './idade';
import { CONTROL_DEFAULTS, controls, hapticsOn, isSolo, onControlsChange, setControl, setHaptics, setSolo, type ControlPrefs, type JoyMode, type JoySize, type PadGlyphs } from './settings';

const CSS = `
.tcs{display:flex;flex-direction:column;gap:8px;margin:6px 0}
.tcs h3{margin:6px 0 0;font-size:15px;letter-spacing:.5px;opacity:.85;text-transform:uppercase}
.tcs-row{display:flex;align-items:center;justify-content:space-between;gap:10px;min-height:44px}
.tcs-row>span{font-weight:600;text-align:left;flex:1;min-width:0}
.tcs-seg{display:flex;border-radius:12px;overflow:hidden;border:2px solid rgba(255,255,255,.2);flex:none}
.tcs-seg button{font:inherit;font-weight:700;font-size:13px;border:0;background:transparent;color:inherit;padding:8px 10px;min-width:44px;min-height:40px;cursor:pointer;touch-action:manipulation}
.tcs-seg button.on{background:#5ef0ff;color:#1a0b3d}
.tcs-sw{position:relative;width:52px;height:30px;flex:none}
.tcs-sw input{position:absolute;opacity:0;inset:0;margin:0;cursor:pointer}
.tcs-sw i{position:absolute;inset:0;border-radius:99px;background:rgba(255,255,255,.2);transition:background .15s;pointer-events:none}
.tcs-sw i::after{content:'';position:absolute;left:3px;top:3px;width:24px;height:24px;border-radius:50%;background:#fff;transition:transform .15s}
.tcs-sw input:checked+i{background:#4fd67a}
.tcs-sw input:checked+i::after{transform:translateX(22px)}
.tcs-row.col{flex-direction:column;align-items:stretch;gap:6px}
.tcs-seg button{min-width:64px;min-height:44px;font-size:14px}
.tcs-slider{display:flex;align-items:center;gap:10px}
.tcs-slider input{flex:1;height:32px;accent-color:#5ef0ff}
.tcs-slider b{min-width:48px;text-align:right}
.tcs-pos{display:flex;flex-direction:column;align-items:center;gap:4px}
.tcs-pos-box{position:relative;width:min(100%,150px);border-radius:16px;border:2px solid rgba(255,255,255,.3);background:linear-gradient(180deg,rgba(94,240,255,.10),rgba(255,255,255,.04));touch-action:none;cursor:grab;overflow:hidden}
.tcs-pos-box.drag{cursor:grabbing;border-color:#5ef0ff}
.tcs-pos-joy,.tcs-pos-btn{position:absolute;transform:translate(-50%,-50%);border-radius:50%;pointer-events:none}
.tcs-pos-joy{border:2px dashed rgba(255,255,255,.75);background:rgba(255,255,255,.14)}
.tcs-pos-joy.fixed{border-style:solid}
.tcs-pos-joy b{position:absolute;left:50%;top:50%;width:46%;height:46%;transform:translate(-50%,-50%);border-radius:50%;background:rgba(255,255,255,.9)}
.tcs-pos-btn{top:82%;width:16%;aspect-ratio:1;background:rgba(255,176,58,.6)}
.tcs-pos small{opacity:.8;font-size:12px;text-align:center}
.tcs-reset{font:inherit;font-weight:700;font-size:13px;align-self:center;border:2px solid rgba(255,255,255,.25);background:transparent;color:inherit;border-radius:12px;padding:8px 14px;min-height:40px;cursor:pointer}
.tcs-sec{border-radius:14px;background:rgba(255,255,255,.06);padding:0 10px}
.tcs-sec[open]{padding-bottom:8px}
.tcs-sec>summary{list-style:none;cursor:pointer;display:flex;align-items:center;gap:8px;min-height:46px;font-weight:800;font-size:15px;letter-spacing:.4px;text-transform:uppercase;-webkit-tap-highlight-color:transparent}
.tcs-sec>summary::-webkit-details-marker{display:none}
.tcs-sec>summary::after{content:'';margin-left:auto;width:9px;height:9px;border-right:3px solid currentColor;border-bottom:3px solid currentColor;transform:rotate(45deg);opacity:.6;transition:transform .15s}
.tcs-sec[open]>summary::after{transform:rotate(-135deg)}
.tcs-sec>summary svg{flex:none}
.tcs-sec .tcs-body{display:flex;flex-direction:column;gap:8px}
.tcs-keys{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:6px}
.tcs-key{font:inherit;color:inherit;display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:44px;padding:4px 10px;border-radius:12px;border:2px solid rgba(255,255,255,.2);background:transparent;cursor:pointer;text-align:left;font-weight:600;font-size:14px}
.tcs-key.wait{border-color:#ffd34a;background:rgba(255,211,74,.16)}
.tcs-key>span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tcs-key>b{display:flex;gap:3px;flex:none;font-weight:700;font-size:12px}
.tcs-note{font-size:12.5px;opacity:.75;margin:0}
.tcs-pad{display:flex;align-items:center;gap:8px;font-weight:700;min-height:36px}
.tcs-pad i.dot{width:10px;height:10px;border-radius:50%;background:#888;flex:none}
.tcs-pad.on i.dot{background:#4fd67a}
.tcs-pad span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:13px}
.tcs-glyphs{display:flex;gap:4px;align-items:center}
.tcs-age-auto{font:inherit;font-weight:700;font-size:13px;align-self:center;border:2px solid rgba(255,255,255,.25);background:transparent;color:inherit;border-radius:12px;padding:6px 14px;min-height:40px;cursor:pointer}
.tcs-age-auto.on{border-color:#5ef0ff;background:rgba(94,240,255,.2)}
.tc-solo{display:inline-flex;align-items:center;gap:10px;padding:6px 12px 6px 14px;border-radius:999px;background:rgba(20,8,50,.72);color:#fff;font:700 14px var(--font,'Fredoka',system-ui,sans-serif);border:2px solid rgba(255,255,255,.22);cursor:pointer;user-select:none;-webkit-tap-highlight-color:transparent;min-height:44px;box-sizing:border-box}
.tc-solo small{display:block;font-weight:500;font-size:11px;opacity:.75}
`;
let cssDone = false;
function css(): void {
  if (cssDone) return;
  cssDone = true;
  const s = document.createElement('style');
  s.textContent = CSS;
  document.head.appendChild(s);
}

function seg<T extends string>(cur: T, opts: [T, string][], set: (v: T) => void): HTMLElement {
  const box = document.createElement('div');
  box.className = 'tcs-seg';
  for (const [v, label] of opts) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    b.classList.toggle('on', v === cur);
    b.onclick = () => {
      set(v);
      tap('light');
      box.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
    };
    box.appendChild(b);
  }
  return box;
}
function sw(on: boolean, set: (v: boolean) => void): HTMLElement {
  const l = document.createElement('label');
  l.className = 'tcs-sw';
  l.innerHTML = '<input type="checkbox"><i></i>';
  const inp = l.querySelector('input')!;
  inp.checked = on;
  inp.onchange = () => {
    set(inp.checked);
    tap('light');
  };
  return l;
}
function row(label: string, ctl: HTMLElement): HTMLElement {
  const r = document.createElement('div');
  r.className = 'tcs-row';
  const s = document.createElement('span');
  s.textContent = label;
  r.append(s, ctl);
  return r;
}

/** Prévia arrastável: "Arraste o analógico para onde for confortável". */
function posPreview(): HTMLElement {
  const wrap = document.createElement('div');
  wrap.className = 'tcs-pos';
  const box = document.createElement('div');
  box.className = 'tcs-pos-box';
  box.dataset.touchIgnore = '';
  const W = window.innerWidth || 400,
    H = window.innerHeight || 800;
  box.style.aspectRatio = `${W} / ${H}`;
  // em retrato a prévia ficava com ~330 px de altura (metade do painel): limita a ~200 px
  box.style.width = `min(100%, ${Math.round(Math.min(150, (200 * W) / H))}px)`;
  box.innerHTML = '<i class="tcs-pos-joy"><b></b></i><i class="tcs-pos-btn"></i>';
  const joy = box.querySelector('.tcs-pos-joy') as HTMLElement;
  const btn = box.querySelector('.tcs-pos-btn') as HTMLElement;
  const hint = document.createElement('small');
  hint.textContent = t('controls.posHint', 'Arraste o analógico para onde for confortável');
  const draw = () => {
    const p = controls.joyPos;
    const R = (joyRadius() / Math.min(W, H)) * 100; // % do lado menor
    const left = controls.lefty ? 1 - p.x : p.x;
    joy.style.left = left * 100 + '%';
    joy.style.top = p.y * 100 + '%';
    joy.style.width = `${R * 2 * (Math.min(W, H) / W)}%`;
    joy.style.aspectRatio = '1';
    btn.style.left = (controls.lefty ? 0.14 : 0.86) * 100 + '%';
    btn.classList.toggle('fixed', controls.joyMode === 'fixed');
    joy.classList.toggle('fixed', controls.joyMode === 'fixed');
  };
  let pid = -1;
  const set = (e: PointerEvent) => {
    const r = box.getBoundingClientRect();
    let fx = (e.clientX - r.left) / r.width;
    if (controls.lefty) fx = 1 - fx;
    const x = Math.max(0.06, Math.min(0.48, fx));
    const y = Math.max(0.4, Math.min(0.94, (e.clientY - r.top) / r.height));
    setControl('joyPos', { x: Math.round(x * 1000) / 1000, y: Math.round(y * 1000) / 1000 });
    draw();
  };
  box.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    pid = e.pointerId;
    try {
      box.setPointerCapture(pid);
    } catch {
      /* */
    }
    box.classList.add('drag');
    tap('light');
    set(e);
  });
  box.addEventListener('pointermove', (e) => e.pointerId === pid && set(e));
  const up = (e: PointerEvent) => {
    if (e.pointerId !== pid) return;
    pid = -1;
    box.classList.remove('drag');
  };
  box.addEventListener('pointerup', up);
  box.addEventListener('pointercancel', up);
  box.addEventListener('lostpointercapture', up);
  wrap.append(box, hint);
  draw();
  const off = onControlsChange(() => (wrap.isConnected ? draw() : off()));
  return wrap;
}

function slider(val: number, min: number, max: number, step: number, set: (v: number) => void, fmt: (v: number) => string): HTMLElement {
  const box = document.createElement('div');
  box.className = 'tcs-slider';
  const inp = document.createElement('input');
  inp.type = 'range';
  inp.min = String(min);
  inp.max = String(max);
  inp.step = String(step);
  inp.value = String(val);
  const out = document.createElement('b');
  out.textContent = fmt(val);
  inp.oninput = () => {
    out.textContent = fmt(+inp.value);
    set(+inp.value);
  };
  inp.onchange = () => tap('light');
  box.append(inp, out);
  return box;
}

const ICON = {
  age: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><circle cx="8" cy="9" r="3" fill="currentColor"/><rect x="5.5" y="13" width="5" height="8" rx="2.4" fill="currentColor"/><circle cx="17" cy="6" r="3.4" fill="currentColor"/><rect x="13.8" y="10.5" width="6.4" height="10.5" rx="3" fill="currentColor"/></svg>',
  touch: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><rect x="2" y="6" width="20" height="12" rx="3" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="7.5" cy="12" r="2.4" fill="currentColor"/><circle cx="17" cy="12" r="1.7" fill="currentColor"/></svg>',
  kbm: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><rect x="1.5" y="6" width="14" height="11" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M4.5 10h1.6M8 10h1.6M11.5 10h1.2M5 13.5h7" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><rect x="17.5" y="8" width="5" height="9" rx="2.5" fill="none" stroke="currentColor" stroke-width="2"/></svg>',
  pad: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M6.5 7h11a4.5 4.5 0 014.4 3.6l.9 4.6a2.6 2.6 0 01-4.6 2.1L16.5 15h-9l-1.7 2.3a2.6 2.6 0 01-4.6-2.1l.9-4.6A4.5 4.5 0 016.5 7z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M7.5 9.6v3M6 11.1h3" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><circle cx="16.6" cy="11.1" r="1.2" fill="currentColor"/></svg>',
};

function section(id: string, icon: string, title: string, open: boolean, body: (HTMLElement | null)[]): HTMLDetailsElement {
  const d = document.createElement('details');
  d.className = 'tcs-sec';
  d.dataset.sec = id;
  d.open = open;
  const sm = document.createElement('summary');
  sm.innerHTML = icon + '<span></span>';
  sm.querySelector('span')!.textContent = title;
  const b = document.createElement('div');
  b.className = 'tcs-body';
  for (const el of body) if (el) b.appendChild(el);
  d.append(sm, b);
  return d;
}
function note(text: string): HTMLElement {
  const p = document.createElement('p');
  p.className = 'tcs-note';
  p.textContent = text;
  return p;
}
function resetBtn(label: string, fn: () => void): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'tcs-reset';
  b.textContent = label;
  b.onclick = () => {
    tap('light');
    fn();
  };
  return b;
}
const pct = (v: number): string => Math.round(v * 100) + '%';

/** Lista de teclas remapeáveis: tocar numa ação e apertar a tecla nova (Esc cancela). */
function keyList(): HTMLElement {
  const box = document.createElement('div');
  box.className = 'tcs-keys';
  let cancel: (() => void) | null = null;
  const draw = () => {
    cancel?.();
    cancel = null;
    box.innerHTML = '';
    for (const a of REMAPPABLE) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'tcs-key';
      b.dataset.action = a;
      b.innerHTML = '<span></span><b></b>';
      b.querySelector('span')!.textContent = actionLabel(a);
      b.querySelector('b')!.innerHTML = codesOf(a).slice(0, 1).map(keyGlyph).join('') || '—';
      b.onclick = () => {
        if (b.classList.contains('wait')) return;
        tap('light');
        cancel?.();
        box.querySelectorAll('.wait').forEach((x) => x.classList.remove('wait'));
        b.classList.add('wait');
        b.querySelector('b')!.textContent = t('in.press', 'Aperte uma tecla…');
        cancel = captureInput((code) => {
          cancel = null;
          if (code !== 'Escape') rebind(a as Action, code);
          draw();
        });
      };
      box.appendChild(b);
    }
  };
  draw();
  const off = onBindings(() => (box.isConnected ? draw() : off()));
  return box;
}

function padStatus(): HTMLElement {
  const d = document.createElement('div');
  d.className = 'tcs-pad';
  d.innerHTML = '<i class="dot"></i><span></span><div class="tcs-glyphs"></div>';
  const draw = () => {
    const on = padConnected();
    d.classList.toggle('on', on);
    d.querySelector('span')!.textContent = on ? padId().replace(/\s*\((STANDARD GAMEPAD\s*)?Vendor:.*$/i, '').trim() || t('in.pad.on', 'Controle ligado') : t('in.pad.none', 'Nenhum controle. Aperte um botão nele.');
    d.querySelector('.tcs-glyphs')!.innerHTML = [PAD.A, PAD.B, PAD.X, PAD.Y].map((b) => padGlyph(b, glyphFamily())).join('');
  };
  draw();
  const iv = window.setInterval(() => (d.isConnected ? draw() : window.clearInterval(iv)), 1000);
  return d;
}

/**
 * Renderiza "Controles" dentro de `host` (substitui o conteúdo): Idade · Toque · Teclado e mouse · Controle.
 * A seção do aparelho em uso já vem aberta.
 */
export function renderControlsSettings(host: HTMLElement): void {
  css();
  const wasOpen = new Set([...host.querySelectorAll<HTMLDetailsElement>('details.tcs-sec[open]')].map((d) => d.dataset.sec));
  const first = !host.querySelector('details.tcs-sec');
  const mode = getInputMode();
  const isOpen = (id: string, def: boolean) => (first ? def : wasOpen.has(id));
  host.innerHTML = '';
  host.classList.add('tcs');
  const h = document.createElement('h3');
  h.textContent = t('controls.title', 'Controles');
  const redraw = () => renderControlsSettings(host);

  /* idade */
  const auto = document.createElement('button');
  auto.type = 'button';
  auto.className = 'tcs-age-auto';
  auto.textContent = t('idade.auto', 'Não dizer');
  auto.classList.toggle('on', controls.age === '');
  auto.onclick = () => {
    tap('light');
    setControl('age', '');
    setControl('ageAsked', true);
    auto.classList.add('on');
  };
  const ageSec = section('age', ICON.age, t('idade.sec', 'Idade'), isOpen('age', !controls.age), [
    agePicker(() => auto.classList.remove('on')),
    auto,
    note(t('idade.why', 'É para os botões ficarem do tamanho da sua mão.')),
  ]);

  /* toque */
  const sens = row(t('controls.sens', 'Sensibilidade da câmera'), slider(controls.lookSens, 0.4, 2.5, 0.05, (v) => setControl('lookSens', v), pct));
  sens.classList.add('col');
  const pos = row(t('controls.pos', 'Posição do analógico'), posPreview());
  pos.classList.add('col');
  const touchSec = section('touch', ICON.touch, t('in.sec.touch', 'Toque'), isOpen('touch', mode === 'touch'), [
    row(
      t('controls.joyMode', 'Analógico'),
      seg<JoyMode>(controls.joyMode, [['float', t('controls.float', 'Flutuante')], ['fixed', t('controls.fixed', 'Fixo')]], (v) => setControl('joyMode', v)),
    ),
    row(
      t('controls.joySize', 'Tamanho do joystick'),
      seg<JoySize>(controls.joySize, [['S', t('controls.small', 'P')], ['M', t('controls.medium', 'M')], ['L', t('controls.large', 'G')]], (v) => setControl('joySize', v)),
    ),
    pos,
    sens,
    row(t('controls.lefty', 'Modo canhoto (trocar lados)'), sw(controls.lefty, (v) => setControl('lefty', v))),
    row(t('controls.gyro', 'Mirar com giroscópio'), sw(controls.gyro, (v) => setControl('gyro', v))),
    row(t('settings.haptics', 'Vibração'), sw(hapticsOn(), (v) => setHaptics(v))),
  ]);

  /* teclado e mouse */
  const msens = row(t('in.mouseSens', 'Sensibilidade do mouse'), slider(controls.mouseSens, 0.3, 3, 0.05, (v) => setControl('mouseSens', v), pct));
  msens.classList.add('col');
  const kbmSec = section('kbm', ICON.kbm, t('in.sec.kbm', 'Teclado e mouse'), isOpen('kbm', mode === 'kbm'), [
    msens,
    note(t('in.keys.how', 'Toque numa ação e aperte a tecla nova.')),
    keyList(),
    isDefaultBindings() ? null : resetBtn(t('in.keys.reset', 'Teclas padrão'), () => resetBindings()),
  ]);

  /* controle */
  const psens = row(t('in.padSens', 'Sensibilidade do analógico'), slider(controls.padSens, 0.3, 3, 0.05, (v) => setControl('padSens', v), pct));
  psens.classList.add('col');
  const padSec = section('pad', ICON.pad, t('in.sec.pad', 'Controle'), isOpen('pad', mode === 'pad'), [
    padStatus(),
    psens,
    row(
      t('in.rumble', 'Vibração do controle'),
      sw(controls.rumble, (v) => {
        setControl('rumble', v);
        if (v) padRumble(0.7, 160);
      }),
    ),
    row(
      t('in.glyphs', 'Desenho dos botões'),
      seg<PadGlyphs>(controls.padGlyphs, [['auto', t('in.glyphs.auto', 'Auto')], ['xbox', 'ABXY'], ['ps', '✕○□△'], ['switch', 'BAYX']], (v) => setControl('padGlyphs', v)),
    ),
  ]);

  const common = row(t('controls.invertY', 'Inverter vertical'), sw(controls.invertY, (v) => setControl('invertY', v)));
  const calm = row(t('controls.calmCam', 'Câmera calma (balança menos)'), sw(controls.calmCam, (v) => setControl('calmCam', v)));
  host.append(h, ageSec, touchSec, kbmSec, padSec, common, calm);
  host.append(
    resetBtn(t('controls.reset', 'Restaurar padrão'), () => {
      (Object.keys(CONTROL_DEFAULTS) as (keyof ControlPrefs)[]).forEach((k) => {
        if (k === 'age' || k === 'ageAsked') return; // a idade não é "padrão de fábrica": fica
        const v = CONTROL_DEFAULTS[k];
        setControl(k, (typeof v === 'object' ? { ...v } : v) as never);
      });
      resetBindings();
      redraw();
    }),
  );
  // trocou de aparelho com a tela aberta: abre a seção dele
  const off = onInputMode((m) => {
    if (!host.isConnected || !host.querySelector('details.tcs-sec')) return off();
    const d = host.querySelector<HTMLDetailsElement>(`details.tcs-sec[data-sec=${m}]`);
    if (d) d.open = true;
  });
  offMode?.();
  offMode = off;
  offKeys?.();
  offKeys = onBindings(() => {
    // o botão "Teclas padrão" aparece/some
    if (host.isConnected && !!host.querySelector('.tcs-sec[data-sec=kbm] .tcs-reset') === isDefaultBindings()) redraw();
  });
}
let offMode: (() => void) | null = null;
let offKeys: (() => void) | null = null;

/**
 * Chave "Jogar sozinho" (sem bots), lembrada por jogo. Coloque na tela inicial do jogo.
 * `onChange` é chamado na hora em que o jogador muda.
 */
export function soloToggle(game: string, onChange?: (solo: boolean) => void, sub?: string): HTMLLabelElement {
  css();
  const l = document.createElement('label');
  l.className = 'tc-solo';
  l.dataset.touchIgnore = '';
  l.innerHTML = '<span><b></b><small></small></span><span class="tcs-sw"><input type="checkbox"><i></i></span>';
  l.querySelector('b')!.textContent = t('solo.label', 'Jogar sozinho');
  l.querySelector('small')!.textContent = sub ?? t('solo.sub', 'sem bots');
  const inp = l.querySelector('input')!;
  inp.checked = isSolo(game);
  inp.onchange = () => {
    setSolo(game, inp.checked);
    tap('light');
    onChange?.(inp.checked);
  };
  ['pointerdown', 'click', 'touchstart'].forEach((ev) => l.addEventListener(ev, (e) => e.stopPropagation()));
  return l;
}
