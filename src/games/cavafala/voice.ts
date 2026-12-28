/* ============================================================
 *  CAVA & FALA — reconhecimento de voz "segure para falar".
 *   Android (Capacitor): plugin nativo @capacitor-community/speech-recognition
 *     (acessado por registerPlugin('SpeechRecognition'), sem import do pacote:
 *     o lado nativo entra no `cap sync`). pt-BR, até 5 alternativas, resultados
 *     parciais por evento, sem pop-up do Google. O Android usa o modelo offline
 *     quando o pacote de idioma pt-BR está baixado no aparelho.
 *   Web: window.SpeechRecognition / webkitSpeechRecognition (Chrome/Edge).
 *   Testes: window.__cavafalaSpeechMock = 'canhão de espuma' (ou lista) simula
 *     o resultado do reconhecedor passando pelo mesmo caminho do botão.
 *   Sem nada disso: o jogo cai para digitar (T) ou escolher no círculo.
 *  Dois jeitos de ouvir: segurar para falar (listen) e LIGA/DESLIGA contínuo (listenContinuous):
 *  o reconhecedor reinicia sozinho depois de cada frase/silêncio (com espera crescente se der erro)
 *  e para limpo ao desligar, pausar ou o app ir para o fundo.
 *  NUNCA trava: toda espera do plugin tem tempo-limite; permissão é pedida ANTES de ouvir
 *  (cartão amigável se negar); o medidor da onda usa o nível REAL do microfone quando dá
 *  (web: getUserMedia + AnalyserNode) e, no Android (o reconhecedor do Google segura o
 *  microfone), pulsa com a atividade dos resultados parciais.
 *
 *  PERMISSÃO (na hora em que a criança toca no microfone, depois do cartão com o desenho):
 *   Android/iOS nativo: requestPermissions() do plugin · navegador: getUserMedia() abre a janelinha, solta o
 *   microfone e só então o reconhecedor começa · Safari (iPhone/iPad/Mac): o reconhecedor PRECISA começar
 *   dentro do toque, então ele mesmo pede; se falhar, getUserMedia diz se foi "negado".
 *
 *  ARMADILHAS DO PLUGIN NO ANDROID (lidas no código dele, e que faziam o jogo "não escutar direito"):
 *   · stop() nunca responde quando dá certo → não esperar por ele;
 *   · 'stopped' sai no fim da fala, ANTES do resultado final (que é o que traz as 5 alternativas) e começar de
 *     novo nessa hora joga o resultado fora → espera o final chegar e só depois reinicia;
 *   · erro/silêncio não avisa ninguém → perguntamos isListening() de tempos em tempos.
 * ============================================================ */
import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { getLang } from '../../i18n';

interface SpeechPlugin {
  available(): Promise<{ available: boolean }>;
  start(o: { language?: string; maxResults?: number; prompt?: string; popup?: boolean; partialResults?: boolean }): Promise<{ matches?: string[] } | void>;
  stop(): Promise<void>;
  isListening(): Promise<{ listening: boolean }>;
  checkPermissions(): Promise<{ speechRecognition: string }>;
  requestPermissions(): Promise<{ speechRecognition: string }>;
  addListener(ev: 'partialResults', f: (d: { matches?: string[] }) => void): Promise<PluginListenerHandle>;
  addListener(ev: 'listeningState', f: (d: { status: 'started' | 'stopped' }) => void): Promise<PluginListenerHandle>;
  removeAllListeners(): Promise<void>;
}

const Native = registerPlugin<SpeechPlugin>('SpeechRecognition');

type WebRec = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((e: { resultIndex?: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
};

export type VoiceKind = 'native' | 'web' | 'mock' | 'none';

const LOCALE: Record<string, string> = { pt: 'pt-BR', en: 'en-US', es: 'es-ES', de: 'de-DE', fr: 'fr-FR', it: 'it-IT', ja: 'ja-JP', ko: 'ko-KR', ru: 'ru-RU', tr: 'tr-TR', id: 'id-ID', zh: 'zh-CN' };
/** o vocabulário entende pt-BR + inglês (+ um pouco de espanhol); outros idiomas ouvem em inglês */
function speechLang(): string {
  const l = getLang();
  return l === 'pt' || l === 'en' || l === 'es' ? LOCALE[l] : 'en-US';
}

function mock(): string[] | null {
  const m = (window as unknown as { __cavafalaSpeechMock?: string | string[] }).__cavafalaSpeechMock;
  if (m == null) return null;
  return Array.isArray(m) ? m : [m];
}

function webCtor(): (new () => WebRec) | null {
  const w = window as unknown as { SpeechRecognition?: new () => WebRec; webkitSpeechRecognition?: new () => WebRec };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

const PLAT = Capacitor.getPlatform();
const UA = typeof navigator === 'undefined' ? '' : navigator.userAgent;
/** iPhone/iPad (no iPad o Safari finge ser Mac) */
export const IOS_WEB = PLAT === 'web' && (/iP(hone|ad|od)/.test(UA) || (/Macintosh/.test(UA) && navigator.maxTouchPoints > 1));
/** Safari: o reconhecedor só começa dentro do toque */
const SAFARI = PLAT === 'web' && (IOS_WEB || (/Safari\//.test(UA) && !/Chrome|Chromium|Edg|Android/.test(UA)));
const MOVEL_WEB = PLAT === 'web' && (IOS_WEB || /Android/.test(UA));
/** onde a criança está (para explicar como reativar o microfone) */
export type Onde = 'android' | 'ios' | 'safari-ios' | 'chrome-android' | 'desktop';
export function onde(): Onde {
  return PLAT === 'android' ? 'android' : PLAT === 'ios' ? 'ios' : IOS_WEB ? 'safari-ios' : MOVEL_WEB ? 'chrome-android' : 'desktop';
}

let nativeOk: boolean | null = null;
export function voiceKind(): VoiceKind {
  if (mock()) return 'mock';
  if (Capacitor.isNativePlatform()) return Capacitor.isPluginAvailable('SpeechRecognition') && nativeOk !== false ? 'native' : 'none';
  if (webCtor()) return 'web';
  return 'none';
}

export interface VoiceSession {
  /** solta o botão: espera o resultado final (alternativas) */
  finish(): Promise<string[]>;
  cancel(): void;
}

/** por que não deu para ouvir */
/** perm = negado · unavailable = aparelho sem reconhecedor (ou Ditado/Siri desligado) · net = sem internet · gesto = o Safari quer outro toque · error = outro */
export type VoiceFail = 'perm' | 'unavailable' | 'net' | 'gesto' | 'error';
export interface ListenHooks {
  /** texto parcial (o que já ouviu) */
  onPartial(s: string): void;
  /** nível do microfone 0..1 (~30×/s) */
  onLevel?(v: number): void;
  /** vai abrir o pedido de permissão do sistema (mostre um cartão, não um "carregando") */
  onAskPerm?(): void;
  onError?(why: VoiceFail, detail?: string): void;
}

/** espera no máximo `ms`; depois devolve `fb` (nunca fica infinito) */
export function withTimeout<T>(p: Promise<T>, ms: number, fb: T): Promise<T> {
  return new Promise((res) => {
    const tm = setTimeout(() => res(fb), ms);
    p.then(
      (v) => {
        clearTimeout(tm);
        res(v);
      },
      () => {
        clearTimeout(tm);
        res(fb);
      },
    );
  });
}

/* ------------------------------ permissão ------------------------------ */
export type PermState = 'granted' | 'denied' | 'prompt' | 'unknown';
/** estado da permissão (sem pedir nada) */
export async function micPermission(): Promise<PermState> {
  const k = voiceKind();
  if (k === 'mock') return 'granted';
  if (k === 'native') {
    const r = await withTimeout(Native.checkPermissions(), 3000, null);
    const v = r?.speechRecognition;
    return v === 'granted' ? 'granted' : v === 'denied' ? 'denied' : v ? 'prompt' : 'unknown';
  }
  try {
    const q = await withTimeout(navigator.permissions.query({ name: 'microphone' as PermissionName }), 400, null);
    return q ? q.state : 'unknown';
  } catch {
    return 'unknown';
  }
}
/** o navegador exige começar a ouvir DENTRO do toque (Safari): não dá para pedir antes */
export function pedeNoToque(): boolean {
  return voiceKind() === 'web' && SAFARI;
}
/** abre o pedido do sistema/navegador (a janela espera a criança: até 60 s) */
export async function askMicPermission(): Promise<PermState> {
  const k = voiceKind();
  if (k === 'mock') return 'granted';
  if (k === 'native') {
    const r = await withTimeout(Native.requestPermissions(), 60000, null);
    const v = r?.speechRecognition;
    return v === 'granted' ? 'granted' : v === 'denied' ? 'denied' : v ? 'prompt' : 'unknown';
  }
  if (!navigator.mediaDevices?.getUserMedia) return 'unknown';
  try {
    const st = await navigator.mediaDevices.getUserMedia({ audio: true });
    // solta na hora: no celular só um por vez segura o microfone (o reconhecedor vem a seguir)
    st.getTracks().forEach((x) => x.stop());
    await new Promise((r) => setTimeout(r, 150));
    return 'granted';
  } catch (e) {
    const n = (e as { name?: string }).name;
    return n === 'NotAllowedError' || n === 'SecurityError' ? 'denied' : 'unknown';
  }
}
/** abre os ajustes do app (Android: BloopDevice.openAppSettings) para liberar o microfone; false se não deu */
export async function openAppSettings(): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) return false;
  if (PLAT === 'ios') {
    // iOS: o endereço app-settings: abre a página do Bloop World nos Ajustes
    try {
      window.open('app-settings:', '_system');
      return true;
    } catch {
      return false;
    }
  }
  try {
    const Dev = registerPlugin<{ openAppSettings(): Promise<void> }>('BloopDevice');
    let ok = true;
    await withTimeout(
      Dev.openAppSettings().catch(() => {
        ok = false;
      }),
      3000,
      undefined,
    );
    return ok;
  } catch {
    return false;
  }
}

/* ------------------------------ medidor (onda de verdade) ------------------------------ */
interface Meter {
  stop(): void;
}
/** nível real do microfone: só no computador. No celular (app ou navegador) abrir outro microfone deixa o reconhecedor SURDO. */
async function startMeter(onLevel: (v: number) => void): Promise<Meter | null> {
  if (Capacitor.isNativePlatform() || MOVEL_WEB || SAFARI || !navigator.mediaDevices?.getUserMedia) return null;
  try {
    const stream = await withTimeout(navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: false, autoGainControl: true } }), 4000, null);
    if (!stream) return null;
    const AC = (window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext) as typeof AudioContext;
    const ac = new AC();
    void ac.resume().catch(() => {});
    const src = ac.createMediaStreamSource(stream);
    const an = ac.createAnalyser();
    an.fftSize = 512;
    src.connect(an);
    const buf = new Float32Array(an.fftSize);
    let raf = 0;
    let lv = 0;
    const tick = () => {
      an.getFloatTimeDomainData(buf);
      let sum = 0;
      for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
      const rms = Math.sqrt(sum / buf.length);
      // fala ~0.02..0.3 → 0..1 (escala de "volume" que a criança entende)
      const v = Math.min(1, Math.max(0, (Math.log10(rms + 1e-4) + 2.6) / 2));
      lv = v > lv ? v : lv * 0.82 + v * 0.18;
      onLevel(lv);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return {
      stop() {
        cancelAnimationFrame(raf);
        stream.getTracks().forEach((t) => t.stop());
        void ac.close().catch(() => {});
      },
    };
  } catch {
    return null;
  }
}
/** sem nível real (Android): pulsa com a atividade do reconhecedor (cada pedaço novo ouvido = pico) */
function activityMeter(onLevel: (v: number) => void): { bump(k?: number): void; stop(): void } {
  let lv = 0.15;
  let alive = true;
  const tm = setInterval(() => {
    if (!alive) return;
    lv = Math.max(0.08, lv * 0.86);
    onLevel(lv + Math.random() * 0.06);
  }, 33);
  return {
    bump(k = 1) {
      lv = Math.min(1, lv + 0.45 * k + Math.random() * 0.2);
    },
    stop() {
      alive = false;
      clearInterval(tm);
    },
  };
}
/** medidor em paralelo (não atrasa o reconhecedor): nível real se der, senão pulsa com a atividade */
function bothMeters(onLevel?: (v: number) => void): { bump(k?: number): void; stop(): void } {
  if (!onLevel) return { bump() {}, stop() {} };
  let real: Meter | null = null;
  let dead = false;
  const act = activityMeter((v) => !real && onLevel(v));
  void startMeter(onLevel).then((m) => {
    if (dead) m?.stop();
    else real = m;
  });
  return {
    bump: (k) => act.bump(k),
    stop() {
      dead = true;
      act.stop();
      real?.stop();
    },
  };
}

/** começa a ouvir. null = sem voz agora (o motivo vai em onError; use digitar/círculo). */
export async function listen(hk: ListenHooks): Promise<VoiceSession | null> {
  const kind = voiceKind();
  if (kind === 'mock') {
    const alts = mock()!;
    const act = bothMeters(hk.onLevel);
    let tm = 0;
    tm = window.setTimeout(() => {
      hk.onPartial(alts[0]);
      act.bump();
    }, 250);
    return {
      finish: async () => {
        clearTimeout(tm);
        hk.onPartial(alts[0]);
        await new Promise((r) => setTimeout(r, 120));
        act.stop();
        return alts;
      },
      cancel: () => {
        clearTimeout(tm);
        act.stop();
      },
    };
  }
  if (kind === 'native') return listenNative(hk);
  if (kind === 'web') return listenWeb(hk);
  hk.onError?.('unavailable');
  return null;
}

async function listenNative(hk: ListenHooks): Promise<VoiceSession | null> {
  if (!(await nativeReady(hk))) return null;
  let latest: string[] = [];
  let stopped = false;
  let eventos = 0;
  const act = hk.onLevel ? activityMeter(hk.onLevel) : { bump() {}, stop() {} };
  const subs: PluginListenerHandle[] = [];
  const add = async (p: Promise<PluginListenerHandle>) => {
    const h = await withTimeout(p, 2000, null);
    if (h) subs.push(h);
  };
  await add(
    Native.addListener('partialResults', (d) => {
      if (d.matches?.length) {
        eventos++;
        if (d.matches[0] !== latest[0]) act.bump(Math.min(1.5, Math.abs((d.matches[0]?.length ?? 0) - (latest[0]?.length ?? 0)) / 6 + 0.4));
        latest = d.matches;
        hk.onPartial(d.matches[0]);
      }
    }),
  );
  await add(
    Native.addListener('listeningState', (d) => {
      if (d.status === 'started') act.bump(0.3);
    }),
  );
  // iOS recusa começar com uma sessão anterior aberta; no Android start() já troca a anterior (e stop() nunca responde)
  if (PLAT === 'ios') await withTimeout(Native.stop(), 500, undefined);
  let failed = false;
  const started = Native.start({ language: speechLang(), maxResults: 5, partialResults: true, popup: false }).then(
    (r) => {
      if (r && 'matches' in r && r.matches?.length) latest = r.matches;
    },
    (e) => {
      failed = true;
      if (!stopped) hk.onError?.('error', String(e?.message ?? e));
    },
  );
  const cleanup = () => {
    stopped = true;
    act.stop();
    for (const h of subs) void h.remove().catch(() => {});
    subs.length = 0;
  };
  return {
    async finish() {
      if (failed) {
        cleanup();
        return latest;
      }
      // para e espera o resultado FINAL (é ele que traz as alternativas)
      const n0 = eventos;
      void started;
      void Native.stop().catch(() => {});
      const t0 = Date.now();
      while (Date.now() - t0 < 1500 && eventos === n0) await new Promise((r) => setTimeout(r, 40));
      cleanup();
      return latest;
    },
    cancel() {
      cleanup();
      void Native.stop().catch(() => {});
    },
  };
}

function listenWeb(hk: ListenHooks): VoiceSession | null {
  const C = webCtor();
  if (!C) {
    hk.onError?.('unavailable');
    return null;
  }
  let rec: WebRec;
  try {
    rec = new C();
  } catch {
    hk.onError?.('unavailable');
    return null;
  }
  rec.lang = speechLang();
  rec.interimResults = true;
  rec.continuous = true;
  rec.maxAlternatives = 5;
  let finals: string[] = [];
  let interim: string[] = [];
  let ended = false;
  let endRes: (() => void) | null = null;
  const act = bothMeters(hk.onLevel);
  rec.onresult = (e) => {
    const fin: string[][] = [];
    let it: string[] = [];
    for (let i = 0; i < e.results.length; i++) {
      const r = e.results[i];
      const alts: string[] = [];
      for (let j = 0; j < r.length; j++) alts.push(r[j].transcript);
      if (r.isFinal) fin.push(alts);
      else it = alts;
    }
    // junta frases finais; alternativas da última
    const head = fin
      .slice(0, -1)
      .map((a) => a[0])
      .join(' ');
    const last = fin.length ? fin[fin.length - 1] : [];
    finals = last.map((a) => (head ? head + ' ' : '') + a);
    interim = it.map((a) => (fin.length ? fin.map((x) => x[0]).join(' ') + ' ' : '') + a);
    act.bump();
    hk.onPartial((interim[0] ?? finals[0] ?? '').trim());
  };
  rec.onerror = (e) => {
    if (e.error === 'not-allowed') hk.onError?.('perm', e.error);
    else if (e.error === 'service-not-allowed') hk.onError?.('unavailable', e.error);
    else if (e.error === 'network') hk.onError?.('net', e.error);
    else if (e.error !== 'aborted' && e.error !== 'no-speech') hk.onError?.('error', e.error);
  };
  rec.onend = () => {
    ended = true;
    endRes?.();
  };
  try {
    rec.start();
  } catch {
    act.stop();
    hk.onError?.('error');
    return null;
  }
  return {
    async finish() {
      try {
        rec.stop();
      } catch {
        /* */
      }
      if (!ended) await Promise.race([new Promise<void>((r) => (endRes = r)), new Promise((r) => setTimeout(r, 1500))]);
      act.stop();
      const out = finals.length ? finals : interim;
      return out.map((s) => s.trim()).filter(Boolean);
    },
    cancel() {
      act.stop();
      try {
        rec.abort();
      } catch {
        /* */
      }
    },
  };
}

/* ============================== LIGA/DESLIGA (contínuo) ============================== */
export interface ContHooks extends ListenHooks {
  /** frase completa reconhecida (alternativas) */
  onFinal(alts: string[]): void;
  /** o reconhecedor reiniciou (Android: depois de cada frase/silêncio) */
  onRestart?(): void;
}
export interface ContSession {
  stop(): void;
}

/** permissão + reconhecedor nativo prontos? (com tempo-limite) */
async function nativeReady(hk: ListenHooks): Promise<boolean> {
  if (nativeOk !== true) {
    const r = await withTimeout<{ available: boolean } | null>(Native.available(), 3000, null);
    // sem resposta não é "não tem": tenta assim mesmo (e pergunta de novo da próxima vez)
    if (r) nativeOk = r.available;
  }
  if (nativeOk === false) {
    nativeOk = null; // o reconhecedor pode voltar (iPhone sem rede, serviço atualizando)
    hk.onError?.('unavailable');
    return false;
  }
  let perm = await micPermission();
  if (perm !== 'granted') {
    hk.onAskPerm?.();
    perm = await askMicPermission();
  }
  if (perm !== 'granted') {
    hk.onError?.('perm', perm);
    return false;
  }
  return true;
}

/** ouve sem parar até stop(): cada frase vira onFinal; parciais palavra por palavra em onPartial */
export async function listenContinuous(hk: ContHooks): Promise<ContSession | null> {
  const kind = voiceKind();
  if (kind === 'mock') return contMock(hk);
  if (kind === 'web') return contWeb(hk);
  if (kind === 'native') return (await nativeReady(hk)) ? contNative(hk) : null;
  hk.onError?.('unavailable');
  return null;
}

/** testes: cada valor novo em window.__cavafalaSpeechMock é "falado" palavra por palavra */
function contMock(hk: ContHooks): ContSession {
  const act = bothMeters(hk.onLevel);
  const W = window as unknown as { __cavafalaSpeechMock?: string | string[] };
  let last = '';
  let busy = false;
  const tm = window.setInterval(() => {
    const m = W.__cavafalaSpeechMock;
    const txt = Array.isArray(m) ? m[0] : m;
    if (busy || !txt || txt === last) return;
    last = txt;
    busy = true;
    const words = txt.split(/\s+/);
    let i = 0;
    const step = () => {
      if (!busy) return;
      i++;
      act.bump();
      hk.onPartial(words.slice(0, i).join(' '));
      if (i < words.length) setTimeout(step, 260);
      else
        setTimeout(() => {
          if (!busy) return;
          busy = false;
          hk.onFinal(Array.isArray(m) ? m : [txt]);
          W.__cavafalaSpeechMock = '';
          last = '';
        }, 350);
    };
    setTimeout(step, 150);
  }, 150);
  return {
    stop() {
      busy = false;
      clearInterval(tm);
      act.stop();
    },
  };
}

function contWeb(hk: ContHooks): ContSession | null {
  const C = webCtor();
  if (!C) {
    hk.onError?.('unavailable');
    return null;
  }
  const act = bothMeters(hk.onLevel);
  let alive = true;
  let rec: WebRec | null = null;
  let backoff = 60;
  let falhas = 0;
  let jaAbriu = false;
  let tm = 0;
  /** ouvido mas ainda não fechado (o Safari quase nunca fecha sozinho) */
  let pend: string[] = [];
  let mudou = 0;
  const fecha = (alts: string[]) => {
    pend = [];
    const a = alts.map((x) => x.trim()).filter(Boolean);
    if (a.length) hk.onFinal(a);
  };
  const morre = (why: VoiceFail, det?: string) => {
    alive = false;
    clearInterval(sil);
    act.stop();
    hk.onError?.(why, det);
  };
  const start = () => {
    if (!alive) return;
    try {
      rec = new C();
    } catch {
      morre('unavailable');
      return;
    }
    const r = rec;
    const t0 = Date.now();
    r.lang = speechLang();
    r.interimResults = true;
    // Chrome do Android repete a frase inteira a cada pedaço no modo contínuo: lá é uma frase por vez
    r.continuous = !/Android/.test(UA);
    r.maxAlternatives = 5;
    r.onresult = (e) => {
      backoff = 60;
      falhas = 0;
      let parcial = '';
      for (let i = e.resultIndex ?? 0; i < e.results.length; i++) {
        const res = e.results[i];
        const alts: string[] = [];
        for (let j = 0; j < res.length; j++) alts.push(res[j].transcript.trim());
        act.bump();
        if (res.isFinal) fecha(alts);
        else {
          parcial += (parcial ? ' ' : '') + (alts[0] ?? '');
          pend = parcial === alts[0] ? alts : [parcial];
        }
      }
      if (parcial) {
        mudou = Date.now();
        hk.onPartial(parcial);
      }
    };
    r.onerror = (e) => {
      if (e.error === 'not-allowed') morre(jaAbriu ? 'gesto' : 'perm', e.error);
      else if (e.error === 'service-not-allowed' || e.error === 'language-not-supported') morre('unavailable', e.error);
      else if (e.error === 'audio-capture') morre('error', e.error);
      else if (e.error !== 'no-speech' && e.error !== 'aborted') {
        backoff = Math.min(4000, Math.max(400, backoff * 2));
        if (++falhas >= 3) morre(e.error === 'network' ? 'net' : 'error', e.error);
      }
    };
    r.onend = () => {
      if (!alive) return;
      if (pend.length) fecha(pend);
      // fechou na hora, várias vezes seguidas: não está ouvindo de verdade
      if (Date.now() - t0 > 1500) jaAbriu = true;
      if (Date.now() - t0 < 300 && ++falhas >= 5) return morre('error', 'fecha sozinho');
      hk.onRestart?.();
      tm = window.setTimeout(start, backoff);
    };
    try {
      r.start();
    } catch {
      backoff = Math.min(4000, backoff * 2);
      tm = window.setTimeout(start, backoff);
    }
  };
  // parou de falar e a frase não fechou: fecha nós mesmos (stop() entrega o resultado final com as alternativas)
  const sil = window.setInterval(() => {
    if (!alive || !pend.length || Date.now() - mudou < (SAFARI ? 850 : 1800)) return;
    mudou = Date.now() + 1500;
    try {
      rec?.stop();
    } catch {
      /* */
    }
  }, 120);
  start();
  return {
    stop() {
      alive = false;
      clearTimeout(tm);
      clearInterval(sil);
      act.stop();
      try {
        rec?.abort();
      } catch {
        /* */
      }
    },
  };
}

/** app Android/iOS: uma frase por sessão do reconhecedor; ele fecha → espera o resultado FINAL → recomeça na hora */
function contNative(hk: ContHooks): ContSession {
  const act = hk.onLevel ? activityMeter(hk.onLevel) : { bump() {}, stop() {} };
  const IOS = PLAT === 'ios';
  let alive = true;
  let st: 'parado' | 'ouvindo' | 'fechando' = 'parado';
  let latest: string[] = [];
  let sessao = 0;
  let t0 = 0;
  let mudou = 0;
  let comecou = false;
  let visto = 0;
  let backoff = 80;
  let tm = 0;
  let fim = 0;
  const subs: PluginListenerHandle[] = [];
  const comeca = (espera = backoff) => {
    clearTimeout(tm);
    if (alive) tm = window.setTimeout(start, espera);
  };
  const entrega = () => {
    clearTimeout(fim);
    if (!alive || st === 'parado') return;
    st = 'parado';
    const a = latest;
    latest = [];
    if (a.length) hk.onFinal(a);
    hk.onRestart?.();
    comeca();
  };
  const fechaEm = (ms: number) => {
    st = 'fechando';
    clearTimeout(fim);
    fim = window.setTimeout(entrega, ms);
  };
  const start = () => {
    if (!alive || st !== 'parado') return;
    st = 'ouvindo';
    latest = [];
    comecou = false;
    t0 = mudou = Date.now();
    const s = ++sessao;
    Native.start({ language: speechLang(), maxResults: 5, partialResults: true, popup: false }).then(
      () => {},
      () => {
        if (s !== sessao || st !== 'ouvindo') return;
        st = 'parado';
        backoff = Math.min(4000, Math.max(300, backoff * 1.7));
        comeca();
      },
    );
  };
  void (async () => {
    const add = async (p: Promise<PluginListenerHandle>) => {
      const h = await withTimeout(p, 2000, null);
      if (h) alive ? subs.push(h) : void h.remove();
    };
    await add(
      Native.addListener('partialResults', (d) => {
        if (!d.matches?.length || !d.matches[0]?.trim() || st === 'parado') return;
        backoff = 80;
        if (d.matches[0] !== latest[0]) {
          act.bump(0.8);
          mudou = Date.now();
          hk.onPartial(d.matches[0]);
        }
        latest = d.matches;
        // já tinha parado de falar: este é o resultado final (com as alternativas)
        if (st === 'fechando') fechaEm(120);
      }),
    );
    await add(
      Native.addListener('listeningState', (d) => {
        if (d.status === 'started') {
          comecou = true;
          act.bump(0.3);
        } else if (st === 'ouvindo' && comecou) fechaEm(1400);
      }),
    );
    start();
  })();
  const vigia = window.setInterval(() => {
    if (!alive || st !== 'ouvindo') return;
    const now = Date.now();
    const cala = latest.length ? now - mudou > (IOS ? 850 : 1800) : IOS && now - t0 > 50000;
    if (cala) {
      // parou de falar (o iPhone não fecha a frase sozinho) ou sessão longa demais
      fechaEm(1400);
      void Native.stop().catch(() => {});
      return;
    }
    if (now - t0 < 1500 || now - visto < 700) return;
    visto = now;
    const s = sessao;
    void withTimeout(Native.isListening(), 800, null).then((r) => {
      // deu erro ou cansou de esperar (o plugin não avisa): recomeça
      if (r && !r.listening && alive && s === sessao && st === 'ouvindo') fechaEm(latest.length ? 900 : 0);
    });
  }, 150);
  return {
    stop() {
      alive = false;
      clearTimeout(tm);
      clearTimeout(fim);
      clearInterval(vigia);
      act.stop();
      for (const h of subs) void h.remove().catch(() => {});
      subs.length = 0;
      void Native.stop().catch(() => {});
    },
  };
}
