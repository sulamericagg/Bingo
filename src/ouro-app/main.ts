/* ============================================================
 *  OURO TRUCK — APLICATIVO PRÓPRIO. Mesma pasta do jogo (src/games/ouro), sem o Bloop World em volta.
 *  Sobe com APP=ouro (vite.config.ts → scripts/ouro-app/vite.ts). O que o jogo pede ao Bloop World é trocado no
 *  build pelos arquivos de src/ouro-app/troca. Como gerar e o que muda: docs/OURO-APP.md
 * ============================================================ */
import './base.css';
import './elenco';
import { App } from '@capacitor/app';
import { SplashScreen } from '@capacitor/splash-screen';
import { StatusBar } from '@capacitor/status-bar';
import { audio } from '../core/audio';
import { popBack } from '../core/back';
import { bus } from '../core/events';
import { installFrameCap } from '../core/framecap';
import { setHapticsMirror } from '../core/haptics';
import { isNative } from '../core/platform';
import { detectInitialTier, loadMode, needsDeviceCheck, type Tier } from '../core/quality';
import { persistNow } from '../core/storage';
import { launch } from '../games/ouro/game';
import type { MiniGameHandle } from '../hub/registry';
import { initLang } from '../i18n/langs';
import { padRumble } from '../ui/input/gamepad';
import { initRouter } from '../ui/input/router';
import { ensureTouchCss } from '../ui/touch/css';
import { initErgo } from '../ui/touch/ergo';
import { Abertura } from './abertura';
import { vigia } from './erros';
import { liga } from './servidor';
import { ligaVideo } from './video';
import { music } from '../audio/music';
import { mapa } from '../games/ouro/mapa';
import { desfazTeste } from '../games/ouro/teste-grafico';
import { conteudo } from './troca/conteudo';

const app = document.getElementById('app')!;
let jogo: MiniGameHandle | null = null;

async function abre(): Promise<void> {
  jogo?.destroy();
  app.textContent = '';
  bus.emit('game-launch', 'ouro'); // sons e música do jogo (src/audio/glue.ts)
  bus.emit('host-open', 'ouro'); // teclado e controle (src/ui/input)
  jogo = await launch(app, () => void (isNative && App.minimizeApp()));
}
function sai(): void {
  jogo?.saveNow?.();
  jogo?.pause?.();
  music.pause();
  audio.suspend();
  persistNow();
}
function volta(): void {
  audio.resume();
  music.resume();
  jogo?.resume?.();
}
/** primeira vez no aparelho: mede a GPU depois do filme, com a tela de carregamento (o jogo começa no nível certo) */
async function mede(anda: (k: number) => void): Promise<void> {
  const { runDeviceCheck } = await import('../core/devicecheck');
  await runDeviceCheck({ onProgress: anda });
}
const prazo = (ms: number): Promise<void> => new Promise((q) => setTimeout(q, ms));

async function boot(): Promise<void> {
  vigia();
  // um teste de gráfico que ficou no meio travou o aparelho: volta ao nível de antes
  desfazTeste();
  initLang();
  liga();
  void ligaVideo();
  installFrameCap();
  ensureTouchCss();
  initErgo();
  initRouter();
  setHapticsMirror(padRumble);
  const ab = new Abertura();
  // a tela inicial do Android (logo parada) só sai quando o primeiro quadro do filme está pronto
  const mostra = () => void (isNative && SplashScreen.hide().catch(() => {}));
  if (isNative) {
    StatusBar.hide().catch(() => {});
    App.addListener('pause', sai);
    App.addListener('resume', () => (StatusBar.hide().catch(() => {}), volta()));
    App.addListener('backButton', () => void (popBack() || App.minimizeApp()));
  }
  document.addEventListener('visibilitychange', () => (document.hidden ? sai() : volta()));
  bus.on('ouro-refazer', () => void abre());
  await Promise.race([Promise.all([800, 700, 600].map((p) => document.fonts.load(`${p} 40px 'Barlow SC'`))).catch(() => {}), prazo(1500)]);
  const nova = needsDeviceCheck();
  // aparelho já medido: o menu fica pronto por baixo antes do filme. Primeira vez: filme no nível leve, depois o teste
  if (!nova) await abre().catch((e) => console.warn('[jogo]', e));
  const modo = loadMode();
  // 16 s é o fim de linha: nem aparelho travado deixa a pessoa olhando para a tela inicial
  await Promise.race([ab.filme(nova ? 0 : modo === 'auto' ? detectInitialTier() : (modo as Tier), mostra), ab.fim, prazo(16000)]);
  if (!jogo) {
    const c = ab.espera();
    mostra();
    const quer = conteudo.mapa && !mapa() ? conteudo.mapa() : null;
    if (nova) await Promise.race([mede((k) => c.set(k * 0.8)), prazo(8000)]).catch((e) => console.warn('[teste]', e));
    c.set(0.85);
    await quer;
    c.set(0.95);
    await abre();
  }
  ab.sai();
  if (!music.theme) music.play('menu');
}
void boot();
